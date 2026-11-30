-- CreateTable
CREATE TABLE "bot_sessions" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "userId" TEXT,
    "data" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bot_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bot_sessions_chatId_key" ON "bot_sessions"("chatId");

-- CreateIndex
CREATE INDEX "bot_sessions_userId_idx" ON "bot_sessions"("userId");
