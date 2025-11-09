import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ 
      error: { 
        code: 'AUTH_REQUIRED', 
        message: 'Authentication required. Please log in to access this feature.', 
        details: null, 
        requestId: req.id 
      } 
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        error: { 
          code: 'TOKEN_EXPIRED', 
          message: 'Your session has expired. Please log in again.', 
          details: null, 
          requestId: req.id 
        } 
      });
    }
    return res.status(403).json({ 
      error: { 
        code: 'INVALID_TOKEN', 
        message: 'Invalid authentication token. Please log in again.', 
        details: null, 
        requestId: req.id 
      } 
    });
  }
}

export function generateToken(userId, email) {
  return jwt.sign(
    { userId, email },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}