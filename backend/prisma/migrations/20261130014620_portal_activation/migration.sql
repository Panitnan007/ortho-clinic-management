-- CreateTable
CREATE TABLE "portal_activations" (
    "id" SERIAL NOT NULL,
    "patient_id" INTEGER NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "used_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_by_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portal_activations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "portal_activations_patient_id_created_at_idx" ON "portal_activations"("patient_id", "created_at");

-- AddForeignKey
ALTER TABLE "portal_activations" ADD CONSTRAINT "portal_activations_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_activations" ADD CONSTRAINT "portal_activations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

