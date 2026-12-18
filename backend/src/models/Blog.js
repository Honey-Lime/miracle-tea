const mongoose = require("mongoose");
const { Schema } = mongoose;
// Only normalized editor data goes into either snapshot.
const schema = new Schema(
  {
    draft: Object,
    live: { type: Object, default: null },
    published: Date,
    modified: Date,
    history: [String],
    addresses: [String],
  },
  { timestamps: true, optimisticConcurrency: true },
);
schema.index({ addresses: 1 }, { unique: true });
schema.index({ published: -1, _id: -1 });
schema.index({ "live.products": 1 });
const comment = new Schema(
  {
    article: Schema.Types.ObjectId,
    user: Schema.Types.ObjectId,
    text: String,
    status: { type: String, default: "pending" },
    reply: String,
  },
  { timestamps: true },
);
comment.index({ article: 1, status: 1, createdAt: -1 });
comment.index({ user: 1, article: 1, text: 1 }, { unique: true });
const throttle = new Schema({
  _id: String,
  expires: { type: Date, expires: 0 },
});
module.exports = {
  Article: mongoose.model("BlogArticle", schema),
  Comment: mongoose.model("BlogComment", comment),
  Throttle: mongoose.model("BlogThrottle", throttle),
};
