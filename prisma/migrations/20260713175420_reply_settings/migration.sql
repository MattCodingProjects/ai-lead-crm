-- CreateTable
CREATE TABLE "ReplySettings" (
    "id" TEXT NOT NULL DEFAULT 'reply-settings',
    "signature" TEXT NOT NULL DEFAULT 'Greyline Group · Managed IT, Cape Town · example.com',
    "subject" TEXT NOT NULL DEFAULT 'Re: your enquiry — Greyline Group',
    "agentGuidance" TEXT NOT NULL DEFAULT '',
    "serviceIntros" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReplySettings_pkey" PRIMARY KEY ("id")
);
