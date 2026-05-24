const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Message = require('../models/Message');
const { OpenAI } = require('openai');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

module.exports = (io) => {
  // Socket.io authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }
      
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
      const user = await User.findById(decoded.id).select('-password');
      
      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }
      
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.user.username} (${socket.id})`);
    
    // Broadcast user joined
    io.emit('user_joined', { username: socket.user.username });
    
    // Handle new messages
    socket.on('send_message', async (data) => {
      try {
        const { content } = data;
        
        // Save user message to database
        const message = await Message.create({
          sender: socket.user._id,
          content,
        });
        
        const populatedMessage = await Message.findById(message._id).populate('sender', 'username');
        
        // Broadcast message to everyone
        io.emit('receive_message', populatedMessage);
        
        // Check for AI command
        if (content.trim().startsWith('/ai')) {
          const prompt = content.replace(/^\/ai\s*/i, '');
          
          if (prompt) {
            // Optional: emit an event that AI is "typing"
            io.emit('ai_typing', true);
            
            try {
              const completion = await openai.chat.completions.create({
                messages: [{ role: 'user', content: prompt }],
                model: 'gpt-3.5-turbo', // Or 'gpt-4' depending on key
              });
              
              const aiResponseContent = completion.choices[0].message.content;
              
              const aiMessage = await Message.create({
                content: aiResponseContent,
                isAIResponse: true,
              });
              
              io.emit('receive_message', aiMessage);
            } catch (apiError) {
              console.error('OpenAI API Error:', apiError);
              const errorMessage = await Message.create({
                content: 'Error: Failed to get response from AI.',
                isAIResponse: true,
              });
              io.emit('receive_message', errorMessage);
            } finally {
              io.emit('ai_typing', false);
            }
          }
        }
      } catch (error) {
        console.error('Error handling message:', error);
      }
    });

    // Handle typing indicator
    socket.on('typing', () => {
      socket.broadcast.emit('user_typing', { username: socket.user.username });
    });
    
    socket.on('stop_typing', () => {
      socket.broadcast.emit('user_stop_typing', { username: socket.user.username });
    });

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.user.username}`);
      io.emit('user_left', { username: socket.user.username });
    });
  });
};
