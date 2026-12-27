const mongoose = require('mongoose');

const connectionSchema = new mongoose.Schema({
  userA: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  userB: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  pairKey: { type: String, unique: true, sparse: true },
  status: { type: String, enum: ['pending', 'accepted', 'declined'], default: 'pending' },
  note: { type: String, trim: true, maxlength: 300, default: '' },
  respondedAt: { type: Date, default: null }
}, { timestamps: true });

connectionSchema.index({ userA: 1, userB: 1 }, { unique: true });
connectionSchema.index({ userA: 1, status: 1 });
connectionSchema.index({ userB: 1, status: 1 });
connectionSchema.index({ recipient: 1, status: 1 });

connectionSchema.pre('validate', function () {
  if (this.userA && this.userB) {
    const a = this.userA.toString();
    const b = this.userB.toString();
    this.pairKey = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!this.requestedBy) this.requestedBy = this.userA;
    if (!this.recipient) this.recipient = this.userB;
  }
});

module.exports = mongoose.model('Connection', connectionSchema);
