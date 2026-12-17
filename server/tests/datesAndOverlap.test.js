const test = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateLeavingDate,
  computeStayMetrics,
  isValidDateString,
} = require('../src/utils/dates');
const {
  computeMaxOccupancyForPeriod,
  findFirstAvailableRoomForDates,
} = require('../src/utils/allocation');

test('calculateLeavingDate handles all 4 stay durations accurately', () => {
  assert.equal(calculateLeavingDate('2026-12-14', '1 Day'), '2026-12-15');
  assert.equal(calculateLeavingDate('2026-12-14', '1 Week'), '2026-12-21');
  assert.equal(calculateLeavingDate('2026-12-14', '1 Month'), '2027-01-14');
  assert.equal(calculateLeavingDate('2026-12-14', '1 Year'), '2027-12-14');
});

test('calculateLeavingDate handles month-end and leap-year edge cases', () => {
  // Month-end clamping
  assert.equal(calculateLeavingDate('2026-01-31', '1 Month'), '2026-02-28');
  assert.equal(calculateLeavingDate('2024-01-31', '1 Month'), '2024-02-29'); // leap year
  assert.equal(calculateLeavingDate('2026-03-31', '1 Month'), '2026-04-30');
  assert.equal(calculateLeavingDate('2026-12-31', '1 Month'), '2027-01-31');

  // Leap-year 1 Day and 1 Year transitions
  assert.equal(calculateLeavingDate('2024-02-28', '1 Day'), '2024-02-29');
  assert.equal(calculateLeavingDate('2026-02-28', '1 Day'), '2026-03-01');
  assert.equal(calculateLeavingDate('2024-02-29', '1 Year'), '2025-02-28');

  // Validation rejects invalid calendar dates
  assert.equal(isValidDateString('2024-02-29'), true);
  assert.equal(isValidDateString('2025-02-29'), false);
  assert.equal(isValidDateString('2026-04-31'), false);
});

test('bed is free again on leaving_date (back-to-back non-overlapping bookings)', () => {
  const bookingsForRoom = [
    { joining_date: '2026-12-14', leaving_date: '2026-12-21' },
  ];
  // Requesting Dec 21 to Dec 28 on a 1-Sharing room (capacity 1) must succeed
  const res = computeMaxOccupancyForPeriod(1, bookingsForRoom, '2026-12-21', '2026-12-28');
  assert.equal(res.maxOccupancy, 0);
  assert.equal(res.freeBeds, 1);
  assert.equal(res.hasFreeBed, true);

  // Requesting Dec 20 to Dec 27 overlaps on Dec 20 -> must be full (capacity 1)
  const overlap = computeMaxOccupancyForPeriod(1, bookingsForRoom, '2026-12-20', '2026-12-27');
  assert.equal(overlap.maxOccupancy, 1);
  assert.equal(overlap.freeBeds, 0);
  assert.equal(overlap.hasFreeBed, false);
});

test('sweep-line peak occupancy checks every single day in period and never exceeds capacity', () => {
  // 2-Sharing room (capacity 2):
  // Booking A: Dec 1 - Dec 10 (1 bed)
  // Booking B: Dec 15 - Dec 25 (1 bed)
  // Notice A & B do NOT overlap each other, so a new stay Dec 5 - Dec 20 sees peak 1 < 2 (fits!)
  const nonOverlappingExisting = [
    { joining_date: '2026-12-01', leaving_date: '2026-12-10' },
    { joining_date: '2026-12-15', leaving_date: '2026-12-25' },
  ];
  const canFit = computeMaxOccupancyForPeriod(2, nonOverlappingExisting, '2026-12-05', '2026-12-20');
  assert.equal(canFit.maxOccupancy, 1);
  assert.equal(canFit.hasFreeBed, true);

  // Now Booking A & B overlap on Dec 10 - Dec 15 (peak = 2) -> Dec 5 - Dec 20 MUST be rejected
  const overlappingExisting = [
    { joining_date: '2026-12-01', leaving_date: '2026-12-15' },
    { joining_date: '2026-12-10', leaving_date: '2026-12-25' },
  ];
  const cannotFit = computeMaxOccupancyForPeriod(2, overlappingExisting, '2026-12-05', '2026-12-20');
  assert.equal(cannotFit.maxOccupancy, 2);
  assert.equal(cannotFit.freeBeds, 0);
  assert.equal(cannotFit.hasFreeBed, false);
});

test('findFirstAvailableRoomForDates assigns first room in order within sharing type for whole period', () => {
  const rooms = [
    { id: 5, room_number: '201', sharing_type: '2-Sharing', room_capacity: 2, current_members: 0 },
    { id: 6, room_number: '202', sharing_type: '2-Sharing', room_capacity: 2, current_members: 0 },
    { id: 9, room_number: '501', sharing_type: '5-Sharing', room_capacity: 5, current_members: 0 },
    { id: 1, room_number: '101', sharing_type: '4-Sharing', room_capacity: 4, current_members: 0 },
  ];

  // Room 201 has 2 overlapping bookings for Dec 20-27 -> must skip 201 and assign 202
  const bookingsMap = new Map([
    [
      5,
      [
        { joining_date: '2026-12-18', leaving_date: '2026-12-25' },
        { joining_date: '2026-12-20', leaving_date: '2026-12-28' },
      ],
    ],
  ]);

  const res = findFirstAvailableRoomForDates({
    rooms,
    bookingsByRoomId: bookingsMap,
    sharingType: '2-Sharing',
    joiningDate: '2026-12-20',
    leavingDate: '2026-12-27',
  });

  assert.equal(res.assignedRoom.room_number, '202');
  assert.equal(res.roomsAvailability.length, 2);
  assert.equal(res.roomsAvailability[0].period_available, false);
  assert.equal(res.roomsAvailability[1].period_available, true);

  // 5-Sharing room supports 5 concurrent beds
  const fiveRes = findFirstAvailableRoomForDates({
    rooms,
    bookingsByRoomId: new Map([[9, [
      { joining_date: '2026-12-20', leaving_date: '2026-12-27' },
      { joining_date: '2026-12-20', leaving_date: '2026-12-27' },
      { joining_date: '2026-12-20', leaving_date: '2026-12-27' },
      { joining_date: '2026-12-20', leaving_date: '2026-12-27' },
    ]]]),
    sharingType: '5-Sharing',
    joiningDate: '2026-12-20',
    leavingDate: '2026-12-27',
  });
  assert.equal(fiveRes.assignedRoom.room_number, '501');
  assert.equal(fiveRes.assignedRoom.period_free_beds, 1);
});

test('computeStayMetrics computes upcoming, active, and completed days remaining', () => {
  const upcoming = computeStayMetrics('2026-12-20', '2026-12-27', '2026-12-14');
  assert.equal(upcoming.stay_phase, 'UPCOMING');
  assert.equal(upcoming.starts_in_days, 6);
  assert.equal(upcoming.days_remaining, 7);

  const active = computeStayMetrics('2026-12-10', '2026-12-20', '2026-12-14');
  assert.equal(active.stay_phase, 'ACTIVE');
  assert.equal(active.days_remaining, 6);

  const completed = computeStayMetrics('2026-12-01', '2026-12-14', '2026-12-14');
  assert.equal(completed.stay_phase, 'COMPLETED');
  assert.equal(completed.days_remaining, 0);
});
