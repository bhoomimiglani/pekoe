require('dotenv').config({ override: true });
const express = require('express');
const path = require('path');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const helmet = require('helmet');
const bodyParser = require('body-parser');
const db = require('./db');

if (!db) {
    console.error("CRITICAL: Database client not initialized. Check your .env file.");
}

const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http, {
    cors: { origin: "*" }
});
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

const userSockets = new Map();

if (!JWT_SECRET) {
    console.error("FATAL ERROR: JWT_SECRET is not defined in .env");
    process.exit(1);
}

app.use(helmet({
    contentSecurityPolicy: false,
}));
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

const authenticate = (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    
    jwt.verify(token, JWT_SECRET, async (err, decoded) => {
        if (err) return res.status(401).json({ error: 'Session expired. Please login again.' });
        
        const { data: user, error } = await db.from('users').select('id').eq('id', decoded.id).single();
        if (error || !user) {
            return res.status(401).json({ error: 'User not found. Please log in again.' });
        }
        req.userId = decoded.id;
        req.username = decoded.username;
        next();
    });
};

const USERNAME_RE = /^[a-zA-Z0-9_]{2,24}$/;

app.post('/api/auth/login', async (req, res) => {
    const { username, email } = req.body;
    if (!username || !USERNAME_RE.test(username)) {
        return res.status(400).json({ error: 'Username must be 2–24 characters (letters, numbers, underscore)' });
    }

    const { data: user, error } = await db.from('users').select('*').eq('username', username).maybeSingle();
    if (error) {
        console.error("Supabase Login Error (Fetch):", error.message);
        return res.status(500).json({ error: 'Database error' });
    }

    if (user) {
        const today = new Date().toISOString().split('T')[0];
        let newStreak = user.streak;
        const yesterdayDate = new Date();
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);
        const yesterday = yesterdayDate.toISOString().split('T')[0];

        if (user.last_login !== today) {
            if (user.last_login === yesterday) newStreak++;
            else newStreak = 1;
            await db.from('users').update({ streak: newStreak, last_login: today }).eq('id', user.id);
        }

        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '30d' });
        res.json({ token, user: { ...user, streak: newStreak }, isNewUser: false });
    } else {
        const avatarColor = ['#E8531F', '#7C3AED', '#0D9488', '#2563EB', '#10B981', '#F5A623', '#EF4444', '#00C9B1'][Math.floor(Math.random() * 8)];
        const today = new Date().toISOString().split('T')[0];
        
        const { data: newUser, error: insertError } = await db.from('users').insert([
            { username, email: email || '', peks: 100, avatar_color: avatarColor, streak: 1, last_login: today }
        ]).select().single();

        if (insertError) {
            console.error("Supabase Login Error (Insert):", insertError.message);
            return res.status(500).json({ error: 'Failed to create user' });
        }
        
        await db.from('user_badges').insert([{ user_id: newUser.id, badge_id: 'founder' }]);
        await db.from('peks_history').insert([{ user_id: newUser.id, amt: 100, reason: 'Welcome bonus — Founder! 🌟' }]);
        
        const token = jwt.sign({ id: newUser.id, username }, JWT_SECRET, { expiresIn: '30d' });
        res.json({ token, user: { ...newUser }, isNewUser: true });
    }
});

async function awardPeks(userId, amount, reason) {
    await db.rpc('increment_peks', { user_id_param: userId, amount });
    await db.from('peks_history').insert([{ user_id: userId, amt: amount, reason }]);
    
    const socketId = userSockets.get(userId);
    if (socketId) {
        const { data: user } = await db.from('users').select('peks').eq('id', userId).single();
        if (user) {
            io.to(socketId).emit('balanceUpdate', { peks: user.peks, reason, amt: amount });
        }
    }
}

function parsePollData(poll_data) {
    if (!poll_data) return null;
    return typeof poll_data === 'string' ? JSON.parse(poll_data) : poll_data;
}

async function enrichPosts(posts, userId) {
    if (!posts || posts.length === 0) return [];

    const postIds = posts.map((p) => p.id);
    let userVotes = {};
    let userPollVotes = {};
    let userFlags = new Set();
    let userStars = {};
    let userSentiments = {};

    const commentCounts = {};
    const { data: allComments } = await db.from('comments').select('post_id');
    if (allComments) {
        allComments.forEach((c) => {
            if (postIds.includes(c.post_id)) {
                commentCounts[c.post_id] = (commentCounts[c.post_id] || 0) + 1;
            }
        });
    }

    if (userId) {
        const { data: votes } = await db.from('post_votes').select('post_id, type').eq('user_id', userId).in('post_id', postIds);
        if (votes) votes.forEach((v) => { userVotes[v.post_id] = v.type; });

        const { data: pollVotes } = await db.from('poll_votes').select('post_id, option_index').eq('user_id', userId).in('post_id', postIds);
        if (pollVotes) pollVotes.forEach((v) => { userPollVotes[v.post_id] = v.option_index; });

        const { data: flags } = await db.from('post_flags').select('post_id').eq('user_id', userId).in('post_id', postIds);
        if (flags) flags.forEach((f) => userFlags.add(f.post_id));

        const { data: ratings } = await db.from('post_ratings').select('post_id, stars').eq('user_id', userId).in('post_id', postIds);
        if (ratings) ratings.forEach((r) => { userStars[r.post_id] = r.stars; });

        const { data: sentis } = await db.from('post_sentiments').select('post_id, value').eq('user_id', userId).in('post_id', postIds);
        if (sentis) sentis.forEach((s) => { userSentiments[s.post_id] = s.value; });
    }

    return posts.map((p) => {
        const starCount = p.star_count || 0;
        const starSum = p.star_sum || 0;
        const sentiCount = p.sentiment_count || 0;
        const sentiSum = p.sentiment_sum || 0;
        return {
            ...p,
            poll_data: parsePollData(p.poll_data),
            user_vote: userVotes[p.id] || null,
            user_poll_vote: userPollVotes[p.id] ?? null,
            user_flagged: userFlags.has(p.id),
            user_star: userStars[p.id] || null,
            user_sentiment: userSentiments[p.id] ?? null,
            star_avg: starCount > 0 ? Math.round((starSum / starCount) * 10) / 10 : 0,
            star_count: starCount,
            sentiment_avg: sentiCount > 0 ? Math.round(sentiSum / sentiCount) : null,
            sentiment_count: sentiCount,
            comment_count: commentCounts[p.id] || 0,
        };
    });
}

app.get('/api/posts', async (req, res) => {
    const { sort, type } = req.query;
    const token = req.headers['authorization'];
    let userId = null;

    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            userId = decoded.id;
        } catch (e) {}
    }

    let query = db.from('posts').select('*');

    if (type) {
        query = query.eq('type', type);
    } else if (sort === 'sage') {
        query = query.eq('type', 'sage');
    } else if (sort === 'polls') {
        query = query.eq('type', 'poll');
    }

    if (sort === 'top') {
        query = query.order('votes', { ascending: false });
    } else if (sort === 'hot') {
        query = query.order('votes', { ascending: false });
    } else {
        query = query.order('created_at', { ascending: false });
    }

    const { data: posts, error } = await query.limit(100);

    if (error) {
        console.error('Fetch Error:', error.message);
        return res.status(500).json({ error: 'Failed to fetch posts' });
    }

    let filtered = posts || [];
    if (sort === 'hot' && type !== 'hot' && sort !== 'sage' && sort !== 'polls') {
        filtered = [...filtered].sort((a, b) => {
            const scoreA = (a.votes || 0) - (a.dn || 0);
            const scoreB = (b.votes || 0) - (b.dn || 0);
            return scoreB - scoreA;
        });
    }

    res.json(await enrichPosts(filtered, userId));
});

app.post('/api/posts', authenticate, async (req, res) => {
    const { id, type, circle_id, title, body, sideA, sideB, poll_data } = req.body;
    const userId = req.userId;
    const username = req.username;

    const { data: user, error: userError } = await db.from('users').select('avatar_color').eq('id', userId).single();
    if (userError || !user) {
        return res.status(401).json({ error: 'User profile not found. Please log in again.' });
    }

    const avatarColor = user.avatar_color || '#E8531F';
    const expires_at = type === 'hot'
        ? new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
        : null;
    const { error: insertError } = await db.from('posts').insert([
        {
            id,
            user_id: userId,
            username,
            avatar_color: avatarColor,
            type,
            circle_id,
            title,
            body: body || '',
            sideA: sideA || null,
            sideB: sideB || null,
            poll_data: poll_data || null,
            votes: 0,
            dn: 0,
            expires_at,
            star_sum: 0,
            star_count: 0,
            sentiment_sum: 0,
            sentiment_count: 0,
            flagged: false,
        },
    ]);

    if (insertError) {
        console.error("Insert Error:", insertError.message);
        return res.status(500).json({ error: 'Failed to publish post: ' + insertError.message });
    }
    
    const newPost = {
        id,
        user_id: userId,
        username,
        avatar_color: avatarColor,
        type,
        circle_id,
        title,
        body,
        sideA,
        sideB,
        poll_data: poll_data || null,
        created_at: new Date().toISOString(),
        votes: 0,
        dn: 0,
        expires_at,
        star_avg: 0,
        star_count: 0,
    };
    io.emit('newPost', newPost);

    await db.rpc('increment_peks', { user_id_param: userId, amount: 5 });
    await db.from('peks_history').insert([{ user_id: userId, amt: 5, reason: 'Created a post ✍️' }]);
    res.json({ success: true });
});

app.post('/api/posts/:id/vote', authenticate, async (req, res) => {
    const postId = req.params.id;
    const { type } = req.body;
    const userId = req.userId;

    const { data: existingVote } = await db.from('post_votes').select('type, points_awarded').eq('user_id', userId).eq('post_id', postId).maybeSingle();
    const existingType = existingVote ? existingVote.type : null;
    const alreadyAwarded = existingVote ? existingVote.points_awarded : false;

    const updateCounts = async () => {
        const { data: post } = await db.from('posts').select('votes, dn, user_id, type').eq('id', postId).single();
        if (post) {
            if (type === 'up' && !alreadyAwarded) {
                await awardPeks(post.user_id, 3, `Someone upvoted your post! ▲`);
                await db.from('post_votes').update({ points_awarded: true }).eq('user_id', userId).eq('post_id', postId);
            }

            if ((post.type === 'hot' || post.type === 'townhall') && !alreadyAwarded) {
                await awardPeks(userId, 5, `Participated in ${post.type === 'hot' ? 'Hot Take' : 'Townhall'}! 🏅`);
                await db.from('post_votes').update({ points_awarded: true }).eq('user_id', userId).eq('post_id', postId);
            }

            io.emit('voteUpdate', { postId, votes: post.votes, dn: post.dn });
            res.json({ success: true, votes: post.votes, dn: post.dn, userVote: existingType === type ? null : type });
        } else {
            res.status(404).json({ error: 'Post not found' });
        }
    };

    if (existingType) {
        if (existingType === type) {
            await db.from('post_votes').delete().eq('user_id', userId).eq('post_id', postId);
            if (type === 'up') await db.rpc('decrement_votes', { post_id_param: postId });
            else await db.rpc('decrement_dn', { post_id_param: postId });
        } else {
            await db.from('post_votes').update({ type }).eq('user_id', userId).eq('post_id', postId);
            if (type === 'up') {
                await db.rpc('increment_votes', { post_id_param: postId });
                await db.rpc('decrement_dn', { post_id_param: postId });
            } else {
                await db.rpc('increment_dn', { post_id_param: postId });
                await db.rpc('decrement_votes', { post_id_param: postId });
            }
        }
    } else {
        await db.from('post_votes').insert([{ user_id: userId, post_id: postId, type, points_awarded: false }]);
        if (type === 'up') await db.rpc('increment_votes', { post_id_param: postId });
        else await db.rpc('increment_dn', { post_id_param: postId });
        if (type === 'up') await awardPeks(userId, 1, 'Upvoted a post ▲');
    }

    await updateCounts();
});

app.post('/api/posts/:id/comment', authenticate, async (req, res) => {
    const postId = req.params.id;
    const { text } = req.body;
    const userId = req.userId;
    const username = req.username;

    const { data: user } = await db.from('users').select('avatar_color').eq('id', userId).single();
    if (!user) return res.status(401).json({ error: 'User profile not found' });

    const { data: comment, error } = await db.from('comments').insert([
        { post_id: postId, user_id: userId, username, text, avatar_color: user.avatar_color }
    ]).select().single();

    if (error) return res.status(500).json({ error: 'Failed to post comment' });
    
    io.emit('newComment', comment);

    await awardPeks(userId, 2, 'Commented on a post 💬');
    res.json(comment);
});

app.get('/api/posts/:id/comments', async (req, res) => {
    const { data: comments, error } = await db.from('comments').select('*').eq('post_id', req.params.id).order('created_at', { ascending: false });
    if (error) return res.status(500).json({ error: 'Failed to fetch comments' });
    res.json(comments);
});

app.post('/api/posts/:id/flag', authenticate, async (req, res) => {
    const postId = req.params.id;
    const userId = req.userId;

    const { data: existing } = await db.from('post_flags').select('post_id').eq('user_id', userId).eq('post_id', postId).maybeSingle();
    if (existing) {
        return res.json({ success: true, alreadyFlagged: true });
    }

    await db.from('post_flags').insert([{ user_id: userId, post_id: postId }]);
    await db.from('posts').update({ flagged: true }).eq('id', postId);
    await awardPeks(userId, 10, 'Flagged post for Verify 🔍');

    res.json({ success: true });
});

app.post('/api/posts/:id/rate', authenticate, async (req, res) => {
    const postId = req.params.id;
    const userId = req.userId;
    const stars = Math.min(5, Math.max(1, parseInt(req.body.stars, 10) || 0));
    if (!stars) return res.status(400).json({ error: 'Rating must be 1–5' });

    const { data: post } = await db.from('posts').select('star_sum, star_count').eq('id', postId).single();
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const { data: existing } = await db.from('post_ratings').select('stars').eq('user_id', userId).eq('post_id', postId).maybeSingle();
    let starSum = post.star_sum || 0;
    let starCount = post.star_count || 0;

    if (existing) {
        starSum = starSum - existing.stars + stars;
        await db.from('post_ratings').update({ stars }).eq('user_id', userId).eq('post_id', postId);
    } else {
        starSum += stars;
        starCount += 1;
        await db.from('post_ratings').insert([{ user_id: userId, post_id: postId, stars }]);
        await awardPeks(userId, 2, 'Rated a post ⭐');
    }

    await db.from('posts').update({ star_sum: starSum, star_count: starCount }).eq('id', postId);
    const starAvg = starCount > 0 ? Math.round((starSum / starCount) * 10) / 10 : 0;

    io.emit('ratingUpdate', { postId, star_avg: starAvg, star_count: starCount });
    res.json({ success: true, star_avg: starAvg, star_count: starCount, user_star: stars });
});

app.post('/api/posts/:id/sentiment', authenticate, async (req, res) => {
    const postId = req.params.id;
    const userId = req.userId;
    const value = Math.min(100, Math.max(0, parseInt(req.body.value, 10)));
    if (Number.isNaN(value)) return res.status(400).json({ error: 'Invalid sentiment value' });

    const { data: post } = await db.from('posts').select('sentiment_sum, sentiment_count').eq('id', postId).single();
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const { data: existing } = await db.from('post_sentiments').select('value').eq('user_id', userId).eq('post_id', postId).maybeSingle();
    if (existing) {
        return res.status(400).json({ error: 'You already submitted sentiment for this post' });
    }

    const sentimentSum = (post.sentiment_sum || 0) + value;
    const sentimentCount = (post.sentiment_count || 0) + 1;
    await db.from('post_sentiments').insert([{ user_id: userId, post_id: postId, value }]);
    await db.from('posts').update({ sentiment_sum: sentimentSum, sentiment_count: sentimentCount }).eq('id', postId);
    await awardPeks(userId, 1, 'Shared community sentiment 🌡️');

    const sentimentAvg = Math.round(sentimentSum / sentimentCount);
    io.emit('sentimentUpdate', { postId, sentiment_avg: sentimentAvg, sentiment_count: sentimentCount });
    res.json({ success: true, user_sentiment: value, sentiment_avg: sentimentAvg, sentiment_count: sentimentCount });
});

app.post('/api/posts/:id/poll-vote', authenticate, async (req, res) => {
    const postId = req.params.id;
    const { optionIndex } = req.body;
    const userId = req.userId;

    const { data: post } = await db.from('posts').select('*').eq('id', postId).single();
    if (!post || post.type !== 'poll') return res.status(404).json({ error: 'Poll not found' });
    
    const pollData = (typeof post.poll_data === 'string' ? JSON.parse(post.poll_data) : post.poll_data) || { options: [] };
    
    const { data: existingVote } = await db.from('poll_votes').select('option_index').eq('user_id', userId).eq('post_id', postId).maybeSingle();
    if (existingVote) return res.status(400).json({ error: 'You have already voted in this poll' });

    const { error: voteError } = await db.from('poll_votes').insert([{ user_id: userId, post_id: postId, option_index: optionIndex }]);
    if (voteError) return res.status(500).json({ error: 'Failed to cast vote' });
    
    if (pollData.options[optionIndex]) {
        pollData.options[optionIndex].votes = (pollData.options[optionIndex].votes || 0) + 1;
        pollData.totalVotes = (pollData.totalVotes || 0) + 1;
    }

    await db.from('posts').update({ poll_data: pollData }).eq('id', postId);
    await db.rpc('increment_peks', { user_id_param: userId, amount: 8 });
    await db.from('peks_history').insert([{ user_id: userId, amt: 8, reason: 'Voted in a poll 📊' }]);
    
    io.emit('pollUpdate', { postId, pollData });
    res.json({ success: true, pollData });
});

app.get('/api/circles', async (req, res) => {
    const { data: circles, error } = await db.from('circles').select('*');
    if (error) return res.status(500).json({ error: 'Failed to fetch circles' });
    res.json(circles);
});

app.post('/api/circles/join', authenticate, async (req, res) => {
    const { circle_id } = req.body;
    const userId = req.userId;

    const { error } = await db.from('user_circles').insert([{ user_id: userId, circle_id }], { ignoreDuplicates: true });
    
    if (!error) {
        await db.rpc('increment_peks', { user_id_param: userId, amount: 5 });
        await db.from('peks_history').insert([{ user_id: userId, amt: 5, reason: 'Joined a circle 🏘️' }]);
        await db.rpc('increment_circle_members', { circle_id_param: circle_id });
    }
    res.json({ success: true });
});

app.get('/api/user/profile', authenticate, async (req, res) => {
    const userId = req.userId;
    const { data: user, error: userError } = await db.from('users').select('id, username, email, peks, avatar_color, streak, last_login, created_at').eq('id', userId).single();
    if (userError) return res.status(500).json({ error: 'Failed to fetch profile' });

    const { data: circles } = await db.from('user_circles').select('circle_id').eq('user_id', userId);
    const { data: history } = await db.from('peks_history').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(50);
    const { data: badges } = await db.from('user_badges').select('badge_id').eq('user_id', userId);

    res.json({ 
        user: { ...user, joinedCircles: circles ? circles.map(c => c.circle_id) : [] },
        history: history || [],
        badges: badges ? badges.map(b => b.badge_id) : []
    });
});

app.get('/api/stats/live', async (req, res) => {
    const { data: users } = await db.from('users').select('id');
    const memberCount = users?.length || 0;
    const online = Math.max(1200, memberCount * 12 + userSockets.size * 47 + 8200);
    res.json({ online, members: memberCount });
});

app.get('/api/verify/posts', authenticate, async (req, res) => {
    const { data: posts } = await db.from('posts').select('*').order('created_at', { ascending: false }).limit(100);
    const flagged = (posts || []).filter((p) => p.flagged);
    res.json(await enrichPosts(flagged, req.userId));
});

app.post('/api/user/quest-reward', authenticate, async (req, res) => {
    const amount = Math.min(100, Math.max(1, parseInt(req.body.amount, 10) || 0));
    const reason = (req.body.reason || 'Daily quest complete 🎯').slice(0, 120);
    if (!amount) return res.status(400).json({ error: 'Invalid reward' });
    await awardPeks(req.userId, amount, reason);
    const { data: user } = await db.from('users').select('peks').eq('id', req.userId).single();
    res.json({ success: true, peks: user?.peks });
});

app.post('/api/user/claim-daily', authenticate, async (req, res) => {
    const userId = req.userId;
    const today = new Date().toISOString().split('T')[0];
    const { data: history } = await db.from('peks_history').select('reason, created_at').eq('user_id', userId);
    const already = (history || []).some((h) => {
        const day = (h.created_at || '').split('T')[0];
        return day === today && (h.reason || '').includes('Daily login');
    });
    if (already) return res.json({ success: true, alreadyClaimed: true });
    await awardPeks(userId, 50, 'Daily login bonus 🌅');
    const { data: user } = await db.from('users').select('peks').eq('id', userId).single();
    res.json({ success: true, amt: 50, peks: user?.peks });
});

app.get('/api/leaderboard', async (req, res) => {
    const { data: rows, error } = await db.from('users').select('username, peks, avatar_color').order('peks', { ascending: false }).limit(12);
    if (error) return res.status(500).json({ error: 'Failed to fetch leaderboard' });
    res.json(rows.map(r => ({ name: r.username, peks: r.peks, av: r.avatar_color })));
});

app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

io.on('connection', (socket) => {
    console.log('A user connected');
    
    socket.on('register', (userId) => {
        userSockets.set(userId, socket.id);
        console.log(`Socket registered for user: ${userId}`);
    });

    socket.on('disconnect', () => {
        for (let [uid, sid] of userSockets.entries()) {
            if (sid === socket.id) {
                userSockets.delete(uid);
                break;
            }
        }
    });
});

async function simulateLiveVotes() {
    const { data: posts } = await db.from('posts').select('id, type, votes, dn').in('type', ['hot', 'townhall']);
    if (!posts || posts.length === 0) return;

    const post = posts[Math.floor(Math.random() * posts.length)];
    const side = Math.random() > 0.5 ? 'up' : 'down';
    if (side === 'up') {
        await db.rpc('increment_votes', { post_id_param: post.id });
    } else {
        await db.rpc('increment_dn', { post_id_param: post.id });
    }

    const { data: updated } = await db.from('posts').select('votes, dn').eq('id', post.id).single();
    if (updated) {
        io.emit('voteUpdate', { postId: post.id, votes: updated.votes, dn: updated.dn, simulated: true });
    }
}

setInterval(simulateLiveVotes, 3500);

http.listen(PORT, () => {
    console.log(`PëKœ Live Server running on port ${PORT}`);
});