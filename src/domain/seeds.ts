// Start-Aktivitätstypen und -Getränke mit den festen UUIDs des Originals (D-19, D-75, D-78),
// damit Import und Zusammenführung mit Android-Backups keine Dubletten erzeugen.

import type { ActivityType, DrinkType } from "./model";

const EPOCH = new Date(0).toISOString();

export const ACTIVITY_TYPE_SEEDS: ActivityType[] = [
  { id: "6f1a0c1e-0001-4a14-9b00-000000000001", updatedAt: EPOCH, name: "Gehen", met: 3.8, hcExerciseType: 79 },
  { id: "6f1a0c1e-0002-4a14-9b00-000000000002", updatedAt: EPOCH, name: "Joggen", met: 7.5, hcExerciseType: null },
  { id: "6f1a0c1e-0003-4a14-9b00-000000000003", updatedAt: EPOCH, name: "Radfahren 20 km/h", met: 8.0, hcExerciseType: null },
];

export const DRINK_TYPE_SEEDS: DrinkType[] = [
  { id: "6f1a0c1e-0101-4a14-9b00-000000000101", updatedAt: EPOCH, name: "Cola", kcalPerLiter: 420, amountsMl: [330, 500, 1000], favorite: false },
  { id: "6f1a0c1e-0102-4a14-9b00-000000000102", updatedAt: EPOCH, name: "Saft", kcalPerLiter: 450, amountsMl: [200, 330], favorite: false },
  { id: "6f1a0c1e-0103-4a14-9b00-000000000103", updatedAt: EPOCH, name: "Bier", kcalPerLiter: 430, amountsMl: [330, 500], favorite: false },
];
