ALTER TABLE "User" RENAME COLUMN "subscriptionMonths" TO "subscriptionDays";
UPDATE "User" SET "subscriptionDays" = "subscriptionDays" * 30 WHERE "subscriptionDays" IS NOT NULL;

ALTER TABLE "SubscriptionRequest" RENAME COLUMN "months" TO "days";
UPDATE "SubscriptionRequest" SET "days" = "days" * 30;
