const express = require('express');
const asyncHandler = require('express-async-handler');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { protect, managerOnly } = require('../middleware/authMiddleware');

const router = express.Router();

const startOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const endOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
};

// ================= EMPLOYEE ROUTES =================

// EMPLOYEE: Check-in
router.post(
  '/checkin',
  protect,
  asyncHandler(async (req, res) => {
    const today = startOfDay();
    let record = await Attendance.findOne({
      userId: req.user._id,
      date: { $gte: today, $lte: endOfDay(today) },
    });

    if (record && record.checkInTime) {
      res.status(400);
      throw new Error('Already checked in today');
    }

    const now = new Date();
    const status = now.getHours() > 9 ? 'late' : 'present';

    if (!record) {
      record = await Attendance.create({
        userId: req.user._id,
        date: today,
        checkInTime: now,
        status,
      });
    } else {
      record.checkInTime = now;
      record.status = status;
      await record.save();
    }

    res.json(record);
  })
);

// EMPLOYEE: Check-out
router.post(
  '/checkout',
  protect,
  asyncHandler(async (req, res) => {
    const today = startOfDay();
    const record = await Attendance.findOne({
      userId: req.user._._id,
      date: { $gte: today, $lte: endOfDay(today) },
    });

    if (!record || !record.checkInTime) {
      res.status(400);
      throw new Error('You have not checked in today');
    }

    if (record.checkOutTime) {
      res.status(400);
      throw new Error('Already checked out');
    }

    const now = new Date();
    record.checkOutTime = now;
    const diffMs = now - record.checkInTime;
    const hours = diffMs / (1000 * 60 * 60);
    record.totalHours = Number(hours.toFixed(2));
    await record.save();

    res.json(record);
  })
);

// EMPLOYEE: My history (used by calendar)
router.get(
  '/my-history',
  protect,
  asyncHandler(async (req, res) => {
    const { month } = req.query; // YYYY-MM
    const filter = { userId: req.user._id };

    if (month) {
      const [year, m] = month.split('-').map(Number);
      const start = new Date(year, m - 1, 1);
      const end = new Date(year, m, 0, 23, 59, 59, 999);
      filter.date = { $gte: start, $lte: end };
    }

    const records = await Attendance.find(filter).sort({ date: -1 });
    res.json(records);
  })
);

// EMPLOYEE: Monthly summary
router.get(
  '/my-summary',
  protect,
  asyncHandler(async (req, res) => {
    const { month } = req.query; // YYYY-MM
    const [year, m] = month.split('-').map(Number);
    const start = new Date(year, m - 1, 1);
    const end = new Date(year, m, 0, 23, 59, 59, 999);

    const records = await Attendance.find({
      userId: req.user._id,
      date: { $gte: start, $lte: end },
    });

    let present = 0;
    let absent = 0;
    let late = 0;
    let halfDay = 0;
    let totalHours = 0;

    records.forEach((r) => {
      if (r.status === 'present') present++;
      if (r.status === 'absent') absent++;
      if (r.status === 'late') late++;
      if (r.status === 'half-day') halfDay++;
      totalHours += r.totalHours || 0;
    });

    res.json({ present, absent, late, halfDay, totalHours });
  })
);

// EMPLOYEE: Today status
router.get(
  '/today',
  protect,
  asyncHandler(async (req, res) => {
    const today = startOfDay();
    const record = await Attendance.findOne({
      userId: req.user._id,
      date: { $gte: today, $lte: endOfDay(today) },
    });
    res.json(record || { status: 'not-marked' });
  })
);

// ================= MANAGER ROUTES =================

// MANAGER: All attendance with filters (date range + optional employee)
router.get(
  '/all',
  protect,
  managerOnly,
  asyncHandler(async (req, res) => {
    const { from, to, employeeId } = req.query;
    const filter = {};

    if (from && to) {
      const start = startOfDay(new Date(from));
      const end = endOfDay(new Date(to));
      filter.date = { $gte: start, $lte: end };
    }

    if (employeeId) {
      const user = await User.findOne({ employeeId });
      if (!user) {
        return res.json([]);
      }
      filter.userId = user._id;
    }

    const records = await Attendance.find(filter).populate(
      'userId',
      'name email employeeId department'
    );

    res.json(records);
  })
);

// MANAGER: Export CSV with same filters
router.get(
  '/export',
  protect,
  managerOnly,
  asyncHandler(async (req, res) => {
    const { from, to, employeeId } = req.query;
    const filter = {};

    if (from && to) {
      const start = startOfDay(new Date(from));
      const end = endOfDay(new Date(to));
      filter.date = { $gte: start, $lte: end };
    }

    if (employeeId) {
      const user = await User.findOne({ employeeId });
      if (!user) {
        return res.send('EmployeeId,Name,Department,Date,Status,CheckIn,CheckOut,TotalHours\n');
      }
      filter.userId = user._id;
    }

    const records = await Attendance.find(filter).populate(
      'userId',
      'name email employeeId department'
    );

    let csv =
      'EmployeeId,Name,Department,Date,Status,CheckIn,CheckOut,TotalHours\n';

    records.forEach((r) => {
      csv += `${r.userId.employeeId},${r.userId.name},${
        r.userId.department || ''
      },${r.date.toISOString().slice(0, 10)},${r.status},${
        r.checkInTime || ''
      },${r.checkOutTime || ''},${r.totalHours || 0}\n`;
    });

    res.header('Content-Type', 'text/csv');
    res.attachment('attendance.csv');
    res.send(csv);
  })
);

module.exports = router;
