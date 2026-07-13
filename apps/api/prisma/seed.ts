import { PrismaClient, UserRole } from "@prisma/client";
import * as argon2 from "argon2";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await argon2.hash("Password123!");

  const organizer = await prisma.user.upsert({
    where: { email: "demo@tourismplanner.dev" },
    update: {},
    create: {
      email: "demo@tourismplanner.dev",
      passwordHash,
      firstName: "Dee",
      lastName: "Organizer",
      role: UserRole.TRIP_ORGANIZER,
    },
  });

  const trip = await prisma.trip.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      organizerId: organizer.id,
      name: "Bali Group Trip",
      destination: "Bali",
      country: "Indonesia",
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-08-05"),
      description: "5-day group trip seeded for local development.",
      maxParticipants: 24,
      baseCurrency: "USD",
    },
  });

  const existingDays = await prisma.itineraryDay.count({ where: { tripId: trip.id } });
  if (existingDays === 0) {
    const cursor = new Date(trip.startDate);
    let dayNumber = 1;
    while (cursor <= trip.endDate) {
      await prisma.itineraryDay.create({
        data: { tripId: trip.id, dayNumber, date: new Date(cursor) },
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      dayNumber += 1;
    }
  }

  console.log("Seeded demo user demo@tourismplanner.dev / Password123! with trip:", trip.name);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
