db.getSiblingDB('municipal').createUser({
  user: 'portal',
  pwd: process.env.MONGO_APP_PASSWORD,
  roles: [{ role: 'readWrite', db: 'municipal' }]
});
