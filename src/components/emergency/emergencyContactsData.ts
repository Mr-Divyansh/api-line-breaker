export type EmergencyContactCategory =
  | 'National Emergency'
  | 'Ambulance'
  | 'Hospital Emergency'
  | 'Hospital Reception';

export interface EmergencyContactItem {
  contactId: string;
  contactName: string;
  contactCategory: EmergencyContactCategory;
  phoneNumber: string | null;
  description: string;
  isVerified: boolean;
  isAvailable: boolean;
  availabilityNote: string;
  /** Optional shared map location ID to route users when phone isn't configured */
  fallbackLocationCode?: string;
}

/**
 * Only publicly verified national emergency numbers are enabled for dialing.
 * Fictional/unverified hospital phone numbers are intentionally omitted.
 */
export const EMERGENCY_CONTACTS: EmergencyContactItem[] = [
  {
    contactId: 'national-112',
    contactName: 'National Emergency Number',
    contactCategory: 'National Emergency',
    phoneNumber: '112',
    description:
      "India's single emergency response helpline for police, fire, and medical emergencies.",
    isVerified: true,
    isAvailable: true,
    availabilityNote: 'Verified national number · Opens device dialer',
  },
  {
    contactId: 'ambulance-108',
    contactName: 'Ambulance Helpline (108)',
    contactCategory: 'Ambulance',
    phoneNumber: '108',
    description:
      'Public emergency ambulance response helpline across participating Indian states.',
    isVerified: true,
    isAvailable: true,
    availabilityNote:
      'Verified public helpline · No in-app ambulance dispatch',
  },
  {
    contactId: 'hospital-emergency-desk',
    contactName: 'Hospital Emergency Contact',
    contactCategory: 'Hospital Emergency',
    phoneNumber: null,
    description:
      'Direct phone line for the prototype hospital Emergency Department triage desk.',
    isVerified: false,
    isAvailable: false,
    availabilityNote:
      'Direct number not configured yet — visit ER-01 (Block A, Ground Floor).',
    fallbackLocationCode: 'EMG-01',
  },
  {
    contactId: 'hospital-reception-desk',
    contactName: 'Hospital Reception',
    contactCategory: 'Hospital Reception',
    phoneNumber: null,
    description:
      'Main lobby helpdesk for directions, wheelchair assistance, and visitor queries.',
    isVerified: false,
    isAvailable: false,
    availabilityNote:
      'Direct number not configured yet — visit Main Lobby (Block A, Ground Floor).',
    fallbackLocationCode: 'REC-01',
  },
];
