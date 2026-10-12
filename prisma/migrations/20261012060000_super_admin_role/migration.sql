-- Adding an enum value has to stand alone: Postgres refuses to let a new value be
-- USED in the same transaction that added it, and Prisma runs each migration file in
-- one transaction. The next migration is what promotes anyone to SUPER_ADMIN.
ALTER TYPE "Role" ADD VALUE 'SUPER_ADMIN';
