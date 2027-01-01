const mongoose = require('mongoose');

const directMessageSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  dmKey: { type: String, unique: true, sparse: true },
  lastMessage: {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    content: { type: String },
    sentAt: { type: Date }
  },
  messages: [{
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    content: { type: String, required: true },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    sentAt: { type: Date, default: Date.now }
  }]
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

directMessageSchema.index({ participants: 1, 'lastMessage.sentAt': -1, updated_at: -1 });

directMessageSchema.pre('validate', function () {
  if (Array.isArray(this.participants) && this.participants.length === 2) {
    const sorted = this.participants.map((p) => p.toString()).sort();
    this.dmKey = `${sorted[0]}_${sorted[1]}`;
  }
});

module.exports = mongoose.model('DirectMessage', directMessageSchema);
