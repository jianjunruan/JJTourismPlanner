// Response shapes returned by the API (dates arrive as ISO strings over
// JSON — these are intentionally separate from the zod *input* schemas in
// packages/shared, which validate what the client sends, not what it reads).
import type {
  AccommodationType,
  BudgetCategory,
  ItineraryItemStatus,
  ItineraryItemType,
  ParticipantStatus,
  TransportMode,
  TripStatus,
} from "@tourism-planner/shared";

export interface Trip {
  id: string;
  agencyId: string | null;
  organizerId: string;
  name: string;
  destination: string;
  country: string;
  startDate: string;
  endDate: string;
  description: string | null;
  coverImageUrl: string | null;
  maxParticipants: number | null;
  status: TripStatus;
  baseCurrency: string;
  isPublic: boolean;
  shareToken: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ItineraryItem {
  id: string;
  tripId: string;
  dayId: string;
  type: ItineraryItemType;
  budgetCategory: BudgetCategory;
  title: string;
  description: string | null;
  startDateTime: string;
  endDateTime: string;
  status: ItineraryItemStatus;
  location: string | null;
  googleMapsUrl: string | null;
  estimatedCostMinor: number;
  actualCostMinor: number | null;
  currency: string;
  colorTag: string | null;
  sortOrder: number;
  notes: string | null;
  createdBy: string;
}

export interface ItineraryDay {
  id: string;
  tripId: string;
  dayNumber: number;
  date: string;
  title: string | null;
  notes: string | null;
  items: ItineraryItem[];
}

export interface Participant {
  id: string;
  tripId: string;
  userId: string | null;
  guestName: string | null;
  guestEmail: string | null;
  guestPhone: string | null;
  status: ParticipantStatus;
  isGroupLeader: boolean;
  isDriver: boolean;
  driverLicenseNumber: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  dietaryNotes: string | null;
  amountOwedMinor: number;
  amountPaidMinor: number;
  user: { id: string; email: string; firstName: string; lastName: string; avatarUrl: string | null } | null;
}

export interface VehicleAssignment {
  id: string;
  vehicleId: string;
  participantId: string;
  seatNumber: string | null;
  participant: Participant;
}

export interface Vehicle {
  id: string;
  tripId: string;
  type: string;
  plateNumber: string | null;
  capacity: number;
  driverParticipantId: string | null;
  driverParticipant: Participant | null;
  notes: string | null;
  assignedRiders: VehicleAssignment[];
}

export interface TransportationBooking {
  id: string;
  tripId: string;
  mode: TransportMode;
  provider: string | null;
  bookingReference: string | null;
  pickupLocation: string;
  dropoffLocation: string;
  departureDateTime: string;
  arrivalDateTime: string;
  costMinor: number;
  currency: string;
  vehicleId: string | null;
  vehicle: Vehicle | null;
  notes: string | null;
}

export interface RoomAssignment {
  id: string;
  roomId: string;
  participantId: string;
  participant: Participant;
}

export interface Room {
  id: string;
  accommodationBookingId: string;
  label: string;
  roomType: string | null;
  capacity: number;
  assignments: RoomAssignment[];
}

export interface AccommodationBooking {
  id: string;
  tripId: string;
  name: string;
  type: AccommodationType;
  address: string | null;
  googleMapsUrl: string | null;
  checkInDate: string;
  checkOutDate: string;
  bookingReference: string | null;
  costMinor: number;
  currency: string;
  notes: string | null;
  rooms: Room[];
}

export interface BudgetSummary {
  baseCurrency: string;
  totalBudgetMinor: number;
  estimatedTotalMinor: number;
  actualTotalMinor: number;
  remainingMinor: number;
  perPersonEstimatedMinor: number;
  byCategory: { category: BudgetCategory; estimatedMinor: number; actualMinor: number }[];
}

export interface BudgetLine {
  id: string;
  source: "ITINERARY" | "TRANSPORTATION" | "ACCOMMODATION";
  title: string;
  category: BudgetCategory;
  estimatedMinor: number;
  actualMinor: number | null;
  currency: string;
  date: string;
  status: string | null;
}
