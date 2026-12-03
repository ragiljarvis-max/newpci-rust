/* NEWPCI views/pcishift.js — PCI Shift (Fase 4), port acuan/js/pcishift.
 * Field mengikuti pcishift-forms.js (executeRegistration) + pcishift-master.js
 * defaults (workers/shifts/roles/status/departments): uid, no, tglSJ (log),
 * tglKirim (shift), workerId, workerName, itemName (komposit nama [shift]),
 * qty (durasi jam, default 8), department, role, shiftType, status, erp,
 * attendance, kembali, tagNo, fisik (Y/N), buat (Y/N), note, tags.
 * UID pola acuan: PCISHIFT-<epoch>-<rand4>. Acuan tanpa sortConfig table —
 * default tglKirim desc (log shift terbaru dulu).
 */
(function () {
  'use strict';
  Views.pcishift = Views.makeApp({
    id: 'pcishift',
    title: 'PCI Shift',
    table: 'pcishift',
    cleanDb: true, // Fase 9: tombol Bersihkan Database + 3x y/n
    dbSection: true, // Fase 13: section Database (extraction/ingestion/danger)
    tableConfig: true, // Fase 15: section Table Config (sembunyi/tampil kolom)
    uidPrefix: 'PCISHIFT',
    saveLabel: 'Daftarkan Shift',
    formTitle: 'Log Shift Karyawan',
    sort: { key: 'tglKirim', dir: 'desc' },
    // guard duplikat form acuan: konflik nomor urut 'no' → konfirmasi + timpa
    uniqueKey: 'no',
    uniqueLabel: 'No shift',
    // transform executeRegistration acuan: itemName komposit "Nama [SHIFT]"
    // + tags [SHIFTUPPER] bila kosong
    transform: function (rec) {
      if (!rec.itemName && rec.workerName) rec.itemName = rec.workerName + ' [' + (rec.shiftType || '') + ']';
      if (!rec.tags && rec.shiftType) rec.tags = [String(rec.shiftType).toUpperCase()];
    },
    // IO acuan: -database-import/export-JSON saja (lihat komentar atas)
    io: {
      fuzzy: { 'worker': 'workerName', 'nama pekerja': 'workerName', 'name': 'workerName',
               'id': 'workerId', 'worker id': 'workerId', 'nik': 'workerId',
               'shift': 'shiftType', 'tipe shift': 'shiftType', 'waktu': 'shiftType',
               'system id': 'uid', 'tanggal shift': 'tglKirim', 'department': 'department', 'departemen': 'department' },
      systemKeys: ['uid', 'no', 'tglSJ', 'tglKirim', 'workerId', 'workerName', 'itemName', 'qty', 'department', 'role', 'shiftType', 'status', 'erp', 'attendance', 'kembali', 'tagNo', 'fisik', 'buat', 'note', 'tags'],
      numericKeys: ['no', 'qty'],
      matchKey: 'no',
      dateKey: 'tglKirim',
      exportPrefix: 'PCISHIFT',
      imports: ['json'],
      exports: ['json']
    },
    fields: [
      { key: 'no',         label: 'No',            type: 'number', def: 1 },
      { key: 'tglSJ',      label: 'Tgl Log',       type: 'date' },
      { key: 'tglKirim',   label: 'Tgl Shift',     type: 'date' },
      { key: 'workerId',   label: 'ID Karyawan',   type: 'text', ph: 'nik karyawan' },
      { key: 'workerName', label: 'Nama Karyawan', type: 'text' },
      { key: 'itemName',   label: 'Item Log',      type: 'text', ph: 'Nama [SHIFT] — otomatis di acuan' },
      { key: 'qty',        label: 'Durasi (jam)',  type: 'number', def: 8 },
      { key: 'department', label: 'Departemen',    type: 'list', options: ['OPERATIONS', 'MAINTENANCE', 'HR', 'IT'] },
      { key: 'role',       label: 'Peran',         type: 'list', options: ['SUPERVISOR', 'STAFF', 'SECURITY', 'TECHNICIAN'] },
      { key: 'shiftType',  label: 'Tipe Shift',    type: 'list', options: ['PAGI', 'SORE', 'MALAM', 'LIBUR', 'CUTI'] },
      { key: 'status',     label: 'Status',        type: 'list', options: ['PENDING', 'DONE', 'CUTI', 'SWAPPED'] },
      { key: 'erp',        label: 'Shift ERP',     type: 'text', ph: 'nomor ERP' },
      { key: 'attendance', label: 'Attendance',    type: 'text', ph: 'Planned / Present / Absent…' },
      { key: 'kembali',    label: 'Tgl Kembali',   type: 'date' },
      { key: 'tagNo',      label: 'Tag No',        type: 'text', ph: 'N/A' },
      { key: 'fisik',      label: 'Fisik',         type: 'check', hint: 'Cek fisik selesai' },
      { key: 'buat',       label: 'Buat SJ',       type: 'check', hint: 'SJ sudah dibuat' },
      { key: 'note',       label: 'Catatan',       type: 'text', ph: 'catatan' }
    ],
    columns: [
      { key: 'no',         label: 'No' },
      { key: 'tglSJ',      label: 'Tgl Log',    type: 'date' },
      { key: 'tglKirim',   label: 'Tgl Shift',  type: 'date' },
      { key: 'workerId',   label: 'ID' },
      { key: 'workerName', label: 'Nama Karyawan' },
      { key: 'shiftType',  label: 'Shift' },
      { key: 'department', label: 'Departemen' },
      { key: 'role',       label: 'Peran' },
      { key: 'qty',        label: 'Durasi' },
      { key: 'status',     label: 'Status' },
      { key: 'erp',        label: 'ERP' },
      { key: 'attendance', label: 'Attendance' },
      { key: 'kembali',    label: 'Kembali', type: 'date' },
      { key: 'tagNo',      label: 'Tag' },
      { key: 'fisik',      label: 'Fisik' },
      { key: 'buat',       label: 'Buat' },
      { key: 'note',       label: 'Catatan' }
    ]
  });
})();
