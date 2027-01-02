-- CreateTable
CREATE TABLE "DjVoice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "base" TEXT,
    "live" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DjVoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DjRecording" (
    "id" TEXT NOT NULL,
    "voiceId" TEXT NOT NULL,
    "line" TEXT NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DjRecording_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DjVoice_userId_key" ON "DjVoice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "DjVoice_base_key" ON "DjVoice"("base");

-- CreateIndex
CREATE UNIQUE INDEX "DjRecording_voiceId_line_approved_key" ON "DjRecording"("voiceId", "line", "approved");

-- AddForeignKey
ALTER TABLE "DjVoice" ADD CONSTRAINT "DjVoice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DjRecording" ADD CONSTRAINT "DjRecording_voiceId_fkey" FOREIGN KEY ("voiceId") REFERENCES "DjVoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
