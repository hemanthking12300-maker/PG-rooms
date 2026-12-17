const test = require('node:test');
const assert = require('node:assert/strict');
const {
  FIXED_ROOM_CAPACITY,
  computeRoomStatus,
  naturalRoomCompare,
  findNextAvailableRoom,
  formatRoom,
  assignUserToRoomTx,
} = require('../src/utils/allocation');
const { signToken, authenticate, requireRole } = require('../src/middleware/auth');

test('computeRoomStatus returns AVAILABLE below 4 and FULL at 4', () => {
  assert.equal(FIXED_ROOM_CAPACITY, 4);
  assert.equal(computeRoomStatus(0), 'AVAILABLE');
  assert.equal(computeRoomStatus(1), 'AVAILABLE');
  assert.equal(computeRoomStatus(3), 'AVAILABLE');
  assert.equal(computeRoomStatus(4), 'FULL');
});

test('naturalRoomCompare sorts room numbers sequentially', () => {
  const rooms = [
    { room_number: '104' },
    { room_number: '101' },
    { room_number: '1001' },
    { room_number: '102' },
    { room_number: '103' },
  ];
  const sorted = [...rooms].sort(naturalRoomCompare).map((r) => r.room_number);
  assert.deepEqual(sorted, ['101', '102', '103', '104', '1001']);
});

test('findNextAvailableRoom fills Room 101 -> Room 102 -> Room 103 sequentially', () => {
  const rooms = [
    { id: 3, room_number: '103', room_capacity: 4, current_members: 0 },
    { id: 2, room_number: '102', room_capacity: 4, current_members: 2 },
    { id: 1, room_number: '101', room_capacity: 4, current_members: 3 },
  ];

  let next = findNextAvailableRoom(rooms);
  assert.equal(next.room_number, '101');

  rooms[2].current_members = 4;
  next = findNextAvailableRoom(rooms);
  assert.equal(next.room_number, '102');

  rooms[1].current_members = 4;
  next = findNextAvailableRoom(rooms);
  assert.equal(next.room_number, '103');

  rooms[0].current_members = 4;
  next = findNextAvailableRoom(rooms);
  assert.equal(next, null);
});

test('formatRoom computes accurate available_beds and status', () => {
  const r1 = formatRoom({ id: 1, room_number: '101', room_capacity: 4, current_members: 3 });
  assert.equal(r1.room_capacity, 4);
  assert.equal(r1.available_beds, 1);
  assert.equal(r1.status, 'AVAILABLE');

  const r2 = formatRoom({ id: 2, room_number: '102', room_capacity: 4, current_members: 4 });
  assert.equal(r2.available_beds, 0);
  assert.equal(r2.status, 'FULL');
});

test('assignUserToRoomTx enforces sequential allocation and 4-member ceiling on mock pg transaction', async () => {
  const dbState = {
    users: [{ id: 10, full_name: 'Asha', email: 'asha@test.com', status: 'ACTIVE' }],
    rooms: [
      { id: 1, room_number: '101', sharing_type: '4-Sharing', room_capacity: 4, current_members: 4, status: 'FULL' },
      { id: 2, room_number: '102', sharing_type: '4-Sharing', room_capacity: 4, current_members: 3, status: 'AVAILABLE' },
    ],
    room_members: [
      { id: 1, room_id: 1, user_id: 1 },
      { id: 2, room_id: 1, user_id: 2 },
      { id: 3, room_id: 1, user_id: 3 },
      { id: 4, room_id: 1, user_id: 4 },
      { id: 5, room_id: 2, user_id: 5 },
      { id: 6, room_id: 2, user_id: 6 },
      { id: 7, room_id: 2, user_id: 7 },
    ],
  };

  const mockConn = {
    async query(sql, params = []) {
      if (sql.includes('FROM public.users WHERE id = $1')) {
        return { rows: dbState.users.filter((u) => u.id === params[0]) };
      }
      if (sql.includes('FROM public.room_members rm') && sql.includes('WHERE rm.user_id = $1')) {
        const m = dbState.room_members.find((rm) => rm.user_id === params[0]);
        if (!m) return { rows: [] };
        const r = dbState.rooms.find((rm) => rm.id === m.room_id);
        return { rows: [{ ...m, room_number: r.room_number }] };
      }
      if (sql.includes('FROM public.rooms') && sql.includes('WHERE id = $1')) {
        return { rows: dbState.rooms.filter((r) => r.id === params[0]).map((r) => ({ ...r })) };
      }
      if (sql.includes('FROM public.rooms') && sql.includes('FOR UPDATE')) {
        return { rows: dbState.rooms.map((r) => ({ ...r })) };
      }
      if (sql.includes('SELECT COUNT(*)::int AS cnt FROM public.room_members WHERE room_id = $1')) {
        const cnt = dbState.room_members.filter((m) => m.room_id === params[0]).length;
        return { rows: [{ cnt }] };
      }
      if (sql.startsWith('INSERT INTO public.room_members')) {
        dbState.room_members.push({
          id: dbState.room_members.length + 1,
          room_id: params[0],
          user_id: params[1],
        });
        return { rows: [{ id: dbState.room_members.length }] };
      }
      if (sql.startsWith('UPDATE public.rooms SET current_members = $1, status = $2 WHERE id = $3')) {
        const target = dbState.rooms.find((r) => r.id === params[2]);
        target.current_members = params[0];
        target.status = params[1];
        return { rows: [] };
      }
      throw new Error(`Unexpected SQL in mock: ${sql}`);
    },
  };

  const res = await assignUserToRoomTx(mockConn, { userId: 10, preferSequential: true });
  assert.equal(res.room.room_number, '102');
  assert.equal(res.room.current_members, 4);
  assert.equal(res.room.available_beds, 0);
  assert.equal(res.room.status, 'FULL');

  dbState.users.push({ id: 11, full_name: 'Ravi', email: 'ravi@test.com', status: 'ACTIVE' });
  await assert.rejects(
    () => assignUserToRoomTx(mockConn, { userId: 11, preferSequential: true }),
    (err) => err.message === 'No Rooms Available' && err.statusCode === 409
  );
});

test('JWT auth and role middleware block USER from ADMIN routes', () => {
  const userToken = signToken({ id: 1, email: 'u@test.com', role: 'USER', full_name: 'User' });
  const req = { headers: { authorization: `Bearer ${userToken}` } };
  let statusCode = 200;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  let nextCalled = false;
  authenticate(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(req.auth.role, 'USER');

  let adminNextCalled = false;
  requireRole('ADMIN')(req, res, () => {
    adminNextCalled = true;
  });
  assert.equal(adminNextCalled, false);
  assert.equal(statusCode, 403);
  assert.match(body.message, /Access denied/i);
});
