-- CreateIndex
CREATE INDEX "SavingsGoal_userId_archivedAt_idx" ON "SavingsGoal"("userId", "archivedAt");

-- CreateIndex
CREATE INDEX "SavingsTransfer_monthCloseId_idx" ON "SavingsTransfer"("monthCloseId");
