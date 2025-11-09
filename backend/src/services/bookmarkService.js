import Bookmark from '../models/Bookmark.js';

export async function bookmarkOpportunity(userId, opportunityId, notes = '', tags = []) {
  try {
    const bookmark = new Bookmark({
      userId,
      opportunityId,
      notes,
      tags,
    });
    await bookmark.save();
    return bookmark;
  } catch (error) {
    if (error.code === 11000) {
      throw new Error('Already bookmarked');
    }
    console.error('Error bookmarking opportunity:', error);
    throw error;
  }
}

export async function removeBookmark(userId, opportunityId) {
  try {
    return await Bookmark.findOneAndDelete({ userId, opportunityId });
  } catch (error) {
    console.error('Error removing bookmark:', error);
    throw error;
  }
}

export async function getUserBookmarks(userId, limit = 50, skip = 0) {
  try {
    const bookmarks = await Bookmark.find({ userId })
      .populate('opportunityId')
      .sort({ createdAt: -1 })
      .limit(limit)
      .skip(skip)
      .lean();

    const total = await Bookmark.countDocuments({ userId });

    return { bookmarks, total };
  } catch (error) {
    console.error('Error fetching bookmarks:', error);
    throw error;
  }
}

export async function isBookmarked(userId, opportunityId) {
  try {
    const bookmark = await Bookmark.findOne({ userId, opportunityId }).lean();
    return !!bookmark;
  } catch (error) {
    console.error('Error checking bookmark:', error);
    return false;
  }
}

export async function areBookmarked(userId, opportunityIds) {
  try {
    const bookmarks = await Bookmark.find({
      userId,
      opportunityId: { $in: opportunityIds }
    }).select('opportunityId').lean();
    
    const bookmarkedSet = new Set(bookmarks.map(b => b.opportunityId.toString()));
    return opportunityIds.reduce((acc, id) => {
      acc[id.toString()] = bookmarkedSet.has(id.toString());
      return acc;
    }, {});
  } catch (error) {
    console.error('Error checking bookmarks batch:', error);
    return {};
  }
}