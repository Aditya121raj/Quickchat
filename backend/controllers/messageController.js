const Message = require('../models/Message');

exports.getMessages = async (req, res) => {
  try {
    const messages = await Message.find()
      .populate('sender', 'username')
      .sort({ createdAt: 1 }) // oldest to newest
      .limit(100); // Optional: limit to last 100 messages
    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
