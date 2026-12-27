const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const GitHubStrategy = require('passport-github2').Strategy;
const LinkedInStrategy = require('passport-linkedin-oauth2').Strategy;
const User = require('../models/User');

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});

// Helper for handling OAuth profiles
const handleOAuth = async (provider, profile, done) => {
  try {
    const rawEmail = profile.emails && profile.emails[0] ? profile.emails[0].value : null;
    const email = typeof rawEmail === 'string' && rawEmail.trim() ? rawEmail.trim().toLowerCase() : null;

    let user = await User.findOne({ [`${provider}Id`]: profile.id });
    if (user) {
      return done(null, user);
    }

    if (email) {
      user = await User.findOne({ email });
      if (user) {
        return done(null, false, {
          message: 'linking_required',
          email: user.email,
          existingMethod: user.authProvider,
          provider: provider,
          providerId: profile.id
        });
      }
    }

    const usernameBase = (profile.displayName || profile.username || email?.split('@')[0] || 'user')
      .replace(/\s+/g, '')
      .toLowerCase();
    const username = `${usernameBase}${Math.floor(Math.random() * 1000)}`;

    user = new User({
      email: email || `${profile.id}@${provider}.com`,
      [`${provider}Id`]: profile.id,
      authProvider: provider,
      full_name: profile.displayName || profile.username || 'Anonymous User',
      username,
      isEmailVerified: Boolean(email),
      consent: {
        accepted_at: new Date(),
        terms_version: 'oauth_implicit',
        ip_address: '0.0.0.0'
      }
    });

    await user.save();
    if (email && user.email) {
      const emailService = require('../services/emailService');
      emailService.sendWelcomeEmail(user.email, user.full_name || user.username).catch(console.error);
    }
    return done(null, user);
  } catch (err) {
    return done(err, null);
  }
};

const getCallbackUrl = (provider) => {
  const backendUrl = process.env.BACKEND_URL || 'http://localhost:5000';
  return `${backendUrl.replace(/\/$/, '')}/api/auth/${provider}/callback`;
};

const isConfiguredCredential = (value) =>
  Boolean(value && typeof value === 'string' && value.trim() && !value.startsWith('MOCK_'));

const configuredProviders = {
  google: isConfiguredCredential(process.env.GOOGLE_CLIENT_ID) && isConfiguredCredential(process.env.GOOGLE_CLIENT_SECRET),
  github: isConfiguredCredential(process.env.GITHUB_CLIENT_ID) && isConfiguredCredential(process.env.GITHUB_CLIENT_SECRET),
  linkedin: isConfiguredCredential(process.env.LINKEDIN_CLIENT_ID) && isConfiguredCredential(process.env.LINKEDIN_CLIENT_SECRET)
};

if (configuredProviders.google) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID.trim(),
        clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
        callbackURL: getCallbackUrl('google')
      },
      (accessToken, refreshToken, profile, done) => handleOAuth('google', profile, done)
    )
  );
}

if (configuredProviders.github) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID.trim(),
        clientSecret: process.env.GITHUB_CLIENT_SECRET.trim(),
        callbackURL: getCallbackUrl('github')
      },
      (accessToken, refreshToken, profile, done) => handleOAuth('github', profile, done)
    )
  );
}

if (configuredProviders.linkedin) {
  const linkedInStrategy = new LinkedInStrategy(
    {
      clientID: process.env.LINKEDIN_CLIENT_ID.trim(),
      clientSecret: process.env.LINKEDIN_CLIENT_SECRET.trim(),
      callbackURL: getCallbackUrl('linkedin'),
      scope: ['openid', 'profile', 'email'],
      state: true
    },
    (accessToken, refreshToken, profile, done) => handleOAuth('linkedin', profile, done)
  );

  linkedInStrategy.userProfile = function (accessToken, done) {
    this._oauth2.get('https://api.linkedin.com/v2/userinfo', accessToken, function (err, body) {
      if (err) {
        return done(new Error('failed to fetch user profile'));
      }
      try {
        const json = JSON.parse(body);
        const profile = {
          provider: 'linkedin',
          id: json.sub,
          displayName: json.name,
          emails: [{ value: json.email }],
          _raw: body,
          _json: json
        };
        done(null, profile);
      } catch (e) {
        done(e);
      }
    });
  };

  passport.use(linkedInStrategy);
}

passport.configuredProviders = configuredProviders;
passport.isProviderConfigured = (provider) => Boolean(configuredProviders[provider]);

module.exports = passport;
