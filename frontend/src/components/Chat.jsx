import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { socket } from '../socket';
import { Send, LogOut, Bot, User, Loader2 } from 'lucide-react';

const Chat = () => {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [isAITyping, setIsAITyping] = useState(false);
  const [typingUsers, setTypingUsers] = useState(new Set());
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();
  const currentUser = localStorage.getItem('username');

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }

    // Fetch initial messages
    const fetchMessages = async () => {
      try {
        const res = await axios.get('http://localhost:5005/api/messages', {
          headers: { Authorization: `Bearer ${token}` }
        });
        setMessages(res.data);
        scrollToBottom();
      } catch (err) {
        console.error('Failed to fetch messages:', err);
        if (err.response?.status === 401) {
          handleLogout();
        }
      }
    };

    fetchMessages();

    // Setup Socket
    socket.auth = { token };
    socket.connect();

    socket.on('receive_message', (message) => {
      setMessages((prev) => [...prev, message]);
    });

    socket.on('ai_typing', (isTyping) => {
      setIsAITyping(isTyping);
    });

    socket.on('user_typing', ({ username }) => {
      setTypingUsers((prev) => {
        const newSet = new Set(prev);
        newSet.add(username);
        return newSet;
      });
    });

    socket.on('user_stop_typing', ({ username }) => {
      setTypingUsers((prev) => {
        const newSet = new Set(prev);
        newSet.delete(username);
        return newSet;
      });
    });

    socket.on('connect_error', (err) => {
      console.error('Socket connection error:', err.message);
      if (err.message.includes('Authentication error')) {
        handleLogout();
      }
    });

    return () => {
      socket.off('receive_message');
      socket.off('ai_typing');
      socket.off('user_typing');
      socket.off('user_stop_typing');
      socket.off('connect_error');
      socket.disconnect();
    };
  }, [navigate]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isAITyping]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    socket.disconnect();
    navigate('/login');
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    socket.emit('send_message', { content: newMessage });
    setNewMessage('');
    socket.emit('stop_typing');
  };

  let typingTimeout = null;
  const handleTyping = (e) => {
    setNewMessage(e.target.value);
    
    socket.emit('typing');
    
    if (typingTimeout) clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      socket.emit('stop_typing');
    }, 1500);
  };

  const formatTime = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="w-full max-w-4xl h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-blue-600 text-white p-4 flex justify-between items-center shadow-md z-10">
        <div className="flex items-center gap-2">
          <Bot className="w-8 h-8" />
          <div>
            <h1 className="text-xl font-bold">Nexus AI Chat</h1>
            <p className="text-xs text-blue-200">Start message with /ai to talk to AI</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
            <span className="text-sm font-medium">{currentUser}</span>
          </div>
          <button 
            onClick={handleLogout}
            className="p-2 bg-blue-700 hover:bg-blue-800 rounded-full transition"
            title="Logout"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-4 bg-gray-50 flex flex-col gap-4">
        {messages.map((msg, idx) => {
          const isAI = msg.isAIResponse;
          const isMe = !isAI && msg.sender?.username === currentUser;
          const senderName = isAI ? 'AI Assistant' : msg.sender?.username || 'Unknown';

          return (
            <div 
              key={msg._id || idx} 
              className={`flex flex-col max-w-[75%] ${isMe ? 'self-end' : 'self-start'}`}
            >
              <div className={`flex items-center gap-2 mb-1 ${isMe ? 'flex-row-reverse' : ''}`}>
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs text-white ${isAI ? 'bg-purple-600' : isMe ? 'bg-blue-600' : 'bg-gray-600'}`}>
                  {isAI ? <Bot size={14} /> : <User size={14} />}
                </div>
                <span className="text-xs text-gray-500 font-medium">
                  {senderName} • {formatTime(msg.createdAt)}
                </span>
              </div>
              
              <div 
                className={`p-3 rounded-2xl shadow-sm ${
                  isAI 
                    ? 'bg-purple-100 text-purple-900 rounded-tl-none' 
                    : isMe 
                      ? 'bg-blue-600 text-white rounded-tr-none' 
                      : 'bg-white text-gray-800 border border-gray-200 rounded-tl-none'
                }`}
              >
                <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              </div>
            </div>
          );
        })}
        
        {/* Typing Indicators */}
        {isAITyping && (
          <div className="flex flex-col max-w-[75%] self-start">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-6 h-6 rounded-full bg-purple-600 flex items-center justify-center text-white">
                <Bot size={14} />
              </div>
              <span className="text-xs text-gray-500 font-medium">AI Assistant is typing...</span>
            </div>
            <div className="p-3 bg-purple-50 rounded-2xl rounded-tl-none inline-flex gap-1 w-16">
              <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
          </div>
        )}

        {Array.from(typingUsers).length > 0 && !isAITyping && (
          <div className="text-xs text-gray-400 italic flex items-center gap-2">
            <Loader2 className="w-3 h-3 animate-spin" />
            {Array.from(typingUsers).join(', ')} is typing...
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-gray-200">
        <form onSubmit={handleSendMessage} className="flex gap-2 relative">
          <input
            type="text"
            value={newMessage}
            onChange={handleTyping}
            placeholder="Type a message or /ai <prompt>..."
            className="flex-1 p-3 pr-12 bg-gray-100 border-transparent focus:bg-white border focus:border-blue-500 rounded-full focus:ring-2 focus:ring-blue-200 outline-none transition-all"
          />
          <button
            type="submit"
            disabled={!newMessage.trim()}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

export default Chat;
