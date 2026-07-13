// Mirrors the enums defined in apps/api/prisma/schema.prisma.
// Keep in sync manually — Prisma enums are the source of truth for the DB,
// this copy is what the frontend (which never imports Prisma) builds against.

export const UserRole = {
  SUPER_ADMIN: "SUPER_ADMIN",
  AGENCY_ADMIN: "AGENCY_ADMIN",
  TRIP_ORGANIZER: "TRIP_ORGANIZER",
  PARTICIPANT: "PARTICIPANT",
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const TripStatus = {
  DRAFT: "DRAFT",
  PLANNING: "PLANNING",
  CONFIRMED: "CONFIRMED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
} as const;
export type TripStatus = (typeof TripStatus)[keyof typeof TripStatus];

export const TripCollaboratorRole = {
  OWNER: "OWNER",
  EDITOR: "EDITOR",
  VIEWER: "VIEWER",
} as const;
export type TripCollaboratorRole = (typeof TripCollaboratorRole)[keyof typeof TripCollaboratorRole];

export const ItineraryItemType = {
  TRAVEL: "TRAVEL",
  MEAL: "MEAL",
  ACTIVITY: "ACTIVITY",
  ACCOMMODATION: "ACCOMMODATION",
  ATTRACTION: "ATTRACTION",
  SHOPPING: "SHOPPING",
  ENTERTAINMENT: "ENTERTAINMENT",
  NOTE: "NOTE",
  CUSTOM: "CUSTOM",
} as const;
export type ItineraryItemType = (typeof ItineraryItemType)[keyof typeof ItineraryItemType];

export const ItineraryItemStatus = {
  PLANNED: "PLANNED",
  CONFIRMED: "CONFIRMED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
  SKIPPED: "SKIPPED",
} as const;
export type ItineraryItemStatus = (typeof ItineraryItemStatus)[keyof typeof ItineraryItemStatus];

export const BudgetCategory = {
  ACCOMMODATION: "ACCOMMODATION",
  TRANSPORTATION: "TRANSPORTATION",
  MEALS: "MEALS",
  ATTRACTIONS: "ATTRACTIONS",
  MISCELLANEOUS: "MISCELLANEOUS",
} as const;
export type BudgetCategory = (typeof BudgetCategory)[keyof typeof BudgetCategory];

export const ParticipantStatus = {
  INVITED: "INVITED",
  CONFIRMED: "CONFIRMED",
  DECLINED: "DECLINED",
  WAITLISTED: "WAITLISTED",
  CHECKED_IN: "CHECKED_IN",
  CHECKED_OUT: "CHECKED_OUT",
  CANCELLED: "CANCELLED",
} as const;
export type ParticipantStatus = (typeof ParticipantStatus)[keyof typeof ParticipantStatus];

export const TransportMode = {
  FLIGHT: "FLIGHT",
  TRAIN: "TRAIN",
  BUS: "BUS",
  FERRY: "FERRY",
  RENTAL_CAR: "RENTAL_CAR",
  PRIVATE_VEHICLE: "PRIVATE_VEHICLE",
  OTHER: "OTHER",
} as const;
export type TransportMode = (typeof TransportMode)[keyof typeof TransportMode];

export const AccommodationType = {
  HOTEL: "HOTEL",
  AIRBNB: "AIRBNB",
  HOMESTAY: "HOMESTAY",
  HOSTEL: "HOSTEL",
  RESORT: "RESORT",
  OTHER: "OTHER",
} as const;
export type AccommodationType = (typeof AccommodationType)[keyof typeof AccommodationType];

// UI color mapping for itinerary item types — single source of truth so the
// builder timeline, calendar view, and legend never drift out of sync.
export const ITINERARY_TYPE_COLOR: Record<ItineraryItemType, string> = {
  TRAVEL: "#3B6FD1",
  MEAL: "#C98A1B",
  ATTRACTION: "#7A4FC4",
  ACCOMMODATION: "#2F8F5B",
  SHOPPING: "#C24B7C",
  ENTERTAINMENT: "#5B5BD6",
  ACTIVITY: "#1B8C82",
  NOTE: "#7C8985",
  CUSTOM: "#B08B2A",
};
