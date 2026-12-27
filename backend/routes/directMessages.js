const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const checkSuspended = require('../middleware/checkSuspended');
const directMessageController = require('../controllers/directMessageController');

router.get('/', auth, checkSuspended, directMessageController.getConversations);
router.get('/unread-count', auth, checkSuspended, directMessageController.getUnreadCount);
router.get('/:id', auth, checkSuspended, directMessageController.getConversationById);
router.post('/', auth, checkSuspended, directMessageController.sendMessage);
router.post('/:id/messages', auth, checkSuspended, directMessageController.sendMessage);
router.post('/:id/read', auth, checkSuspended, directMessageController.markAsRead);

module.exports = router;
