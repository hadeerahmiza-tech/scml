/**
 * One definition per importable entity, used by three things at once:
 *   - the .xlsx template generator (headers, dropdowns, example row)
 *   - the validator (types, required, enums)
 *   - "export in import format" (round-trip editing)
 * Keeping them in one place is what stops the template and the parser drifting apart.
 */
export type ColType = 'text' | 'date' | 'int' | 'enum' | 'email' | 'phone' | 'yesno' | 'idno'

export type Col = {
  key: string
  header: string
  type: ColType
  required?: boolean
  options?: string[]
  example: string
  group?: string
  hint?: string
  aliases?: string[]
  width?: number
}

export const PROGRAMS = ['BABY_1', 'BABY_2', 'TODDLER', 'PLAYSCHOOL', 'TADIKA', 'TRANSIT']
export const RELATIONSHIPS = ['FATHER', 'MOTHER', 'GRANDPARENT', 'GUARDIAN', 'OTHER']
export const BLOOD = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']

const guardian = (n: 1 | 2): Col[] => {
  const req = n === 1
  const g = `Guardian ${n}`
  return [
    { key: `guardian${n}_name`, header: `guardian${n}_name`, type: 'text', required: req, example: n === 1 ? 'Mohd Hafiz bin Omar' : '', group: g, width: 24 },
    { key: `guardian${n}_relationship`, header: `guardian${n}_relationship`, type: 'enum', options: RELATIONSHIPS, required: req, example: n === 1 ? 'FATHER' : '', group: g, width: 18 },
    { key: `guardian${n}_ic`, header: `guardian${n}_ic`, type: 'idno', example: n === 1 ? '850312-10-5431' : '', group: g, width: 16 },
    { key: `guardian${n}_phone`, header: `guardian${n}_phone`, type: 'phone', required: req, example: n === 1 ? '019-876 5432' : '', group: g, width: 16 },
    { key: `guardian${n}_email`, header: `guardian${n}_email`, type: 'email', example: n === 1 ? 'hafiz@example.com' : '', group: g, hint: 'If given, a parent login is created', width: 24 },
    { key: `guardian${n}_is_primary`, header: `guardian${n}_is_primary`, type: 'yesno', example: n === 1 ? 'YES' : '', group: g, width: 14 },
    { key: `guardian${n}_is_billing`, header: `guardian${n}_is_billing`, type: 'yesno', example: n === 1 ? 'YES' : '', group: g, width: 14 },
  ]
}

export const ENTITIES: Record<string, { label: string; file: string; columns: Col[]; intro: string[] }> = {
  classrooms: {
    label: 'Classrooms',
    file: 'sicomel-classrooms-template',
    intro: [
      'One row per classroom. Import these FIRST — staff and children both refer to classroom names.',
      'Re-importing a classroom name that already exists UPDATES it. It never creates a duplicate.',
    ],
    columns: [
      { key: 'name', header: 'classroom_name', type: 'text', required: true, example: 'Rama-rama', hint: 'Unique. This is the matching key.', width: 22 },
      { key: 'program', header: 'program_code', type: 'enum', options: PROGRAMS, required: true, example: 'TODDLER', width: 16 },
      { key: 'capacity', header: 'capacity', type: 'int', required: true, example: '12', hint: '1 to 60', width: 10 },
      { key: 'lead_teacher_email', header: 'lead_teacher_email', type: 'email', example: 'aina@sicomel.test', hint: 'Must be an existing staff member', width: 24 },
      { key: 'notes', header: 'notes', type: 'text', example: 'Ground floor, left wing', width: 26 },
    ],
  },
  staff: {
    label: 'Staff (teachers and admins)',
    file: 'sicomel-staff-template',
    intro: [
      'One row per teacher or admin. Import AFTER classrooms so assignments can be matched.',
      'There is no password column. Imported staff are created without a password and must set one from an invitation link.',
      'The email address is the matching key and the login name.',
    ],
    columns: [
      { key: 'full_name', header: 'full_name', type: 'text', required: true, example: 'Nur Aina binti Rahman', width: 26 },
      { key: 'email', header: 'email', type: 'email', required: true, example: 'aina@sicomel.test', hint: 'Unique. This is the matching key.', width: 26 },
      { key: 'phone', header: 'phone', type: 'phone', required: true, example: '012-345 6789', width: 16 },
      { key: 'role', header: 'role', type: 'enum', options: ['ADMIN', 'TEACHER'], required: true, example: 'TEACHER', width: 12 },
      { key: 'ic_number', header: 'ic_number', type: 'idno', example: '880101-14-5523', width: 16 },
      { key: 'assigned_classrooms', header: 'assigned_classrooms', type: 'text', example: 'Rama-rama; Lebah Kecil', hint: 'Separate several with a semicolon', width: 26 },
      { key: 'start_date', header: 'start_date', type: 'date', example: '01/03/2024', width: 14 },
      { key: 'status', header: 'status', type: 'enum', options: ['ACTIVE', 'SUSPENDED'], example: 'ACTIVE', width: 12 },
    ],
  },
  children: {
    label: 'Children and guardians',
    file: 'sicomel-children-template',
    intro: [
      'One row per child. Import AFTER classrooms.',
      'MyKid is the matching key: importing the same MyKid again UPDATES that child rather than creating a second record.',
      'Guardian 1 is required. Leave the Guardian 2 columns blank if there is only one.',
      'Two children sharing a guardian email become siblings under ONE parent login.',
      'To clear an existing value, type --CLEAR-- in the cell. An empty cell leaves the current value alone.',
    ],
    columns: [
      { key: 'full_name', header: 'full_name', type: 'text', required: true, example: 'Aisyah binti Hafiz', group: 'Child', width: 24 },
      { key: 'nickname', header: 'nickname', type: 'text', example: 'Aisyah', group: 'Child', width: 14 },
      { key: 'mykid_no', header: 'mykid', type: 'idno', required: true, example: '230814-14-0234', group: 'Child', hint: 'Matching key', aliases: ['mykid_no', 'ic', 'id'], width: 18 },
      { key: 'dob', header: 'date_of_birth', type: 'date', required: true, example: '14/08/2023', group: 'Child', aliases: ['dob'], width: 15 },
      { key: 'gender', header: 'gender', type: 'enum', options: ['MALE', 'FEMALE'], required: true, example: 'FEMALE', group: 'Child', width: 12 },
      { key: 'classroom_name', header: 'classroom_name', type: 'text', required: true, example: 'Rama-rama', group: 'Child', aliases: ['class', 'classroom'], width: 18 },
      { key: 'program', header: 'program_code', type: 'enum', options: PROGRAMS, example: '', group: 'Child', hint: 'Leave blank to take it from the classroom', width: 15 },
      { key: 'enrolled_on', header: 'enrolment_date', type: 'date', required: true, example: '05/01/2026', group: 'Child', width: 15 },
      { key: 'status', header: 'status', type: 'enum', options: ['ACTIVE', 'WITHDRAWN'], example: 'ACTIVE', group: 'Child', width: 12 },
      { key: 'nfc_uid', header: 'nfc_card_uid', type: 'text', example: '', group: 'Child', hint: 'Optional. Can be assigned later by tapping a card.', width: 18 },
      { key: 'photo_consent', header: 'photo_consent', type: 'yesno', required: true, example: 'YES', group: 'Child', width: 15 },
      { key: 'allergies', header: 'allergies', type: 'text', example: 'Peanut; Egg', group: 'Health', hint: 'Separate several with a semicolon', width: 20 },
      { key: 'medical_notes', header: 'medical_notes', type: 'text', example: '', group: 'Health', width: 24 },
      { key: 'dietary_notes', header: 'dietary_notes', type: 'text', example: 'No beef', group: 'Health', width: 20 },
      { key: 'blood_type', header: 'blood_type', type: 'enum', options: BLOOD, example: '', group: 'Health', width: 12 },
      ...guardian(1),
      ...guardian(2),
      { key: 'emergency_name', header: 'emergency_name', type: 'text', example: 'Puan Salmah', group: 'Emergency', width: 20 },
      { key: 'emergency_phone', header: 'emergency_phone', type: 'phone', example: '013-222 1111', group: 'Emergency', width: 16 },
      { key: 'emergency_relationship', header: 'emergency_relationship', type: 'text', example: 'Grandmother', group: 'Emergency', width: 18 },
      { key: 'school_name', header: 'school_name', type: 'text', example: '', group: 'Transit only', hint: 'Required for TRANSIT', width: 22 },
      { key: 'school_session', header: 'school_session', type: 'enum', options: ['PAGI', 'PETANG'], example: '', group: 'Transit only', width: 14 },
      { key: 'transport_mode', header: 'transport_mode', type: 'enum', options: ['PARENT', 'TASKA_VAN', 'SCHOOL_BUS', 'OTHER'], example: '', group: 'Transit only', width: 16 },
    ],
  },
}

export const GROUP_COLOURS: Record<string, string> = {
  Child: 'FFB84A0F', Health: 'FF2A6E7E', 'Guardian 1': 'FF8A5A00',
  'Guardian 2': 'FF8A5A00', Emergency: 'FFB8321F', 'Transit only': 'FF3C444D',
}
