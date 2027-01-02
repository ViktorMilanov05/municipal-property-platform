# MongoDB models

User email and category names have unique normalized identifiers. Keep password, verification and session hashes out of default projections. Use publicUser for serialized accounts. Match Session.version to User.authVersion on protected requests.

MongoDB TTL indexes clean up pending registrations and expired sessions asynchronously. Check expiration on reads. Preserve property references, category membership, upload metadata and the index on actNumber. Coordinate schema changes with validators, serializers and sample data. Make any migration idempotent in both directions.
