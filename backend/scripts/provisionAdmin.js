const dotenv = require('dotenv');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

dotenv.config({ path: path.join(__dirname, '../.env') });

async function provisionAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const username = (process.env.ADMIN_USERNAME || '').trim() || undefined;
  const fullName = (process.env.ADMIN_FULL_NAME || 'Platform Administrator').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Error: Valid ADMIN_EMAIL environment variable is required.');
    process.exit(1);
  }

  if (!password || password.length < 12 || password === 'admin123') {
    console.error('Error: ADMIN_PASSWORD must be at least 12 characters and not a default password.');
    process.exit(1);
  }

  if (!process.env.MONGO_URI) {
    console.error('Error: MONGO_URI environment variable is required.');
    process.exit(1);
  }

  try {
    await mongoose.connect(process.env.MONGO_URI);
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    let user = await User.findOne({ email });
    if (user) {
      user.password = hashedPassword;
      user.role = 'admin';
      user.adminRole = 'super';
      user.isEmailVerified = true;
      user.banned = false;
      user.deletedAt = null;
      await user.save();
      console.log(`Updated existing admin user: ${email}`);
    } else {
      user = await User.create({
        email,
        password: hashedPassword,
        username: username || email.split('@')[0],
        full_name: fullName,
        role: 'admin',
        adminRole: 'super',
        authProvider: 'local',
        isEmailVerified: true
      });
      console.log(`Provisioned new admin user: ${email}`);
    }

    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('Admin provisioning failed:', err.message);
    process.exit(1);
  }
}

provisionAdmin();
