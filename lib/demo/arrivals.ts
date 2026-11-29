import type { VehicleInput } from "@/lib/validation/schemas";

export interface DemoArrival {
  /** Short id used in the API request. */
  key: string;
  /** Who the arrival was prepared for, shown so the presenter knows whom to look for. */
  preparedFor: string;
  vehicle: VehicleInput;
}

/**
 * Invented vehicles for the live demo (scenario S12), each written for a dormant
 * seed customer whose car is not in stock. Adding one goes through the normal
 * add-vehicle path, so the new-inventory automation finds the customer. They are
 * not real listings, which is why the panel is off unless DEMO_ARRIVALS=true.
 */
export const DEMO_ARRIVALS: readonly DemoArrival[] = [
  {
    key: "bmw-m5",
    preparedFor: "Rachel Cohen",
    vehicle: {
      stock_number: "DEMO-M5", year: 2022, make: "BMW", model: "M5", trim: "Competition xDrive", body_type: "sedan", drivetrain: "AWD",
      fuel_type: "gas", transmission: "automatic", engine: "4.4L Twin-Turbo V8", mileage: 24000, price: 118990, exterior_color: "Marina Bay Blue",
      seats: 5, features: [], description: "All-wheel-drive performance sedan with room for the family and winter tires included.",
    },
  },
  {
    key: "porsche-taycan",
    preparedFor: "Mei Lin",
    vehicle: {
      stock_number: "DEMO-TAYCAN", year: 2022, make: "Porsche", model: "Taycan", trim: "4S", body_type: "sedan", drivetrain: "AWD",
      fuel_type: "electric", transmission: "automatic", engine: "Dual-motor electric", mileage: 31000, price: 109990, exterior_color: "Frozen Blue",
      seats: 4, features: [], description: "Quiet all-electric sports sedan, ideal as a daily commuter.",
    },
  },
];

/** The demo arrival with this key, if there is one. */
export function findDemoArrival(key: string): DemoArrival | undefined {
  return DEMO_ARRIVALS.find((arrival) => arrival.key === key);
}
