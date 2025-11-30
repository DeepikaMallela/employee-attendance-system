const express = require('express');
const asyncHandler = require('express-async-handler');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { protect, managerOnly } = require('../middleware/authMiddleware');

const router = express.Router();

// EMPLOYEE DASHBOARD
router.get(
  '/employee',
  protect,
  asyncHandler(async (req, res) => {
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0, 23, 59, 59, 999);

    const monthRecords = await Attendance.find({
      userId: req.user._id,
      date: { $gte: start, $lte: end },
    }).sort({ date: -1 });

    let present = 0,
      absent = 0,
      late = 0,
      totalHours = 0;

    monthRecords.forEach((r) => {
      if (r.status === 'present') present++;
      if (r.status === 'absent') absent++;
      if (r.status === 'late') late++;
      totalHours += r.totalHours || 0;
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1);

    const todayRecord = await Attendance.findOne({
      userId: req.user._id,
      date: { $gte: today, $lte: tomorrow },
    });

    const last7 = await Attendance.find({
      userId: req.user._id,
      date: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    }).sort({ date: -1 });

    res.json({
      todayStatus: todayRecord || null,
      monthSummary: { present, absent, late, totalHours },
      recent: last7,
    });
  })
);

// MANAGER DASHBOARD
router.get(
  '/manager',
  protect,
  managerOnly,
  asyncHandler(async (req, res) => {
    const totalEmployees = await User.countDocuments({ role: 'employee' });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1);

    const todayRecords = await Attendance.find({
      date: { $gte: today, $lte: tomorrow },
    }).populate('userId', 'department');

    let present = 0,
      lateToday = 0;
    const deptMap = {};
    const presentIds = new Set();

    todayRecords.forEach((r) => {
      if (r.status === 'present' || r.status === 'late') present++;
      if (r.status === 'late') lateToday++;
      presentIds.add(String(r.userId._id));
      const dept = r.userId.department || 'Unknown';
      deptMap[dept] = (deptMap[dept] || 0) + 1;
    });

    const absentCount = totalEmployees - present;

    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const weekRecords = await Attendance.find({
      date: { $gte: weekAgo },
    });

    const trendMap = {};
    weekRecords.forEach((r) => {
      const key = r.date.toISOString().slice(0, 10);
      trendMap[key] = (trendMap[key] || 0) + 1;
    });

    const weeklyTrend = Object.entries(trendMap).map(([date, count]) => ({
      date,
      count,
    }));

    const allEmployees = await User.find({ role: 'employee' });
    const absentEmployees = allEmployees.filter(
      (e) => !presentIds.has(String(e._id))
    );

    res.json({
      totalEmployees,
      today: { present, absent: absentCount },
      lateToday,
      departmentWise: deptMap,
      weeklyTrend,
      absentEmployees,
    });
  })
);

module.exports = router;
