const mongoose = require('mongoose');

const savedRouteSchema = new mongoose.Schema({
  uid: { type: String, required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
  from: { type: String, required: true },
  to: { type: String, required: true },
  vtype: { type: String, enum: ['car', 'bike', 'scooter'], default: null }
}, { timestamps: true });

savedRouteSchema.index({ uid: 1, from: 1, to: 1 }, { unique: true });

module.exports = mongoose.model('SavedRoute', savedRouteSchema);
