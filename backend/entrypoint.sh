#!/bin/sh

# Wait for database to be ready
echo "Waiting for database to be ready..."
until nc -z mysql 3306; do
  sleep 1
done
echo "Database is ready!"

# Synchronize database schema
echo "Synchronizing database schema..."
npx prisma db push

# Seed initial data
echo "Seeding initial data..."
npm run seed

# Start the application
echo "Starting the application..."
npm start
