/**
 * AWE careers form -> Google Sheet
 *
 * Paste this into the AWE Job Applicants sheet: Extensions > Apps Script.
 * It receives submissions from the careers form, saves resumes to Drive,
 * adds a row to the Applicants tab and emails the recruiter.
 *
 * Recruiter and CC emails are already set.
 */

const CONFIG = {
  SHEET_ID: '1VfmRIs99m9Ltm_v3IKPAx6rNHz9GjC0V4ytq4AArq8Y',
  SHEET_NAME: 'Applicants',
  RESUME_FOLDER_ID: '1PG6o7-LL985QF29murtP9BvnzOGgKtSX',
  RECRUITER_EMAIL: 'harley.taylor@aweres.com.au',
  CC_EMAIL: 'russell.perkins@aweres.com.au,laurie.phillips@aweres.com.au',
  MAX_FILE_MB: 5,
  ALLOWED_SOURCES: ['messenger', 'facebook', 'instagram', 'linkedin', 'website', 'direct'],
  ALLOWED_FILE_TYPES: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
};

// Column headers on the Applicants tab. Rows are written by header name,
// so columns can be moved around in the sheet without breaking anything.
const H = {
  received: 'Received',
  source: 'Source',
  cameVia: 'Came via',
  name: 'Full name',
  mobile: 'Mobile',
  email: 'Email',
  rightToWork: 'Right to work',
  location: 'Location',
  state: 'State',
  role: 'Role or trade',
  years: 'Years in trade',
  arrangement: 'Work arrangement',
  rosters: 'Rosters',
  tickets: 'Tickets and licences',
  available: 'Available from',
  resume: 'Resume',
  notes: 'Applicant notes',
  contacted: 'Contacted',
  contactedDate: 'Date contacted'
};

function doGet() {
  return json_({ ok: true, message: 'AWE careers endpoint is running.' });
}

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Bad request' });
  }

  // Spam checks: a hidden field bots fill in, and a minimum time on the page.
  // Bots get a normal-looking success so they don't retry.
  if (data.company_website || Number(data.elapsed || 0) < 4000) {
    return json_({ ok: true });
  }

  const required = ['name', 'mobile', 'email', 'location', 'state', 'role', 'consent'];
  // Only people living in Australia with full working rights can apply.
  if (data.rightToWork !== 'Yes') return json_({ ok: false, error: 'Right to work required' });
  for (const key of required) {
    if (!data[key]) return json_({ ok: false, error: 'Missing ' + key });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const received = new Date();
    let resumeFile = null;

    if (data.resume && data.resume.data) {
      resumeFile = saveResume_(data.resume, data.name, received);
    }

    const sheet = SpreadsheetApp.openById(CONFIG.SHEET_ID).getSheetByName(CONFIG.SHEET_NAME);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const cameVia = clean_(String(data.src || 'direct').toLowerCase());

    const values = {};
    values[H.received] = received;
    values[H.source] = 'Form';
    values[H.cameVia] = CONFIG.ALLOWED_SOURCES.indexOf(cameVia) > -1 ? cameVia : 'other';
    values[H.name] = clean_(data.name);
    values[H.mobile] = clean_(data.mobile);
    values[H.email] = clean_(data.email);
    values[H.rightToWork] = 'Yes';
    values[H.location] = clean_(data.location);
    values[H.state] = clean_(data.state);
    values[H.role] = clean_(data.role);
    values[H.years] = clean_(data.years);
    values[H.arrangement] = clean_(list_(data.arrangement));
    values[H.rosters] = clean_(list_(data.rosters));
    values[H.tickets] = clean_(list_(data.tickets) + (data.ticketsOther ? (data.tickets && data.tickets.length ? ', ' : '') + data.ticketsOther : ''));
    values[H.available] = clean_(data.available);
    values[H.resume] = resumeFile ? '=HYPERLINK("' + resumeFile.getUrl() + '","View resume")' : '';
    values[H.notes] = clean_(data.notes);
    values[H.contacted] = 'No';

    const row = headers.map(function (h) { return h in values ? values[h] : ''; });
    const rowIndex = sheet.getLastRow() + 1;

    // Keep phone numbers as text so leading zeros stay.
    const mobileCol = headers.indexOf(H.mobile) + 1;
    if (mobileCol > 0) sheet.getRange(rowIndex, mobileCol).setNumberFormat('@');

    sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);

    notifyRecruiter_(values, resumeFile);
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Server error' });
  } finally {
    lock.releaseLock();
  }
}

/**
 * When someone marks an applicant as Contacted = Yes, fill in today's date
 * if it's empty. Runs automatically on edits in the sheet.
 */
function onEdit(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== CONFIG.SHEET_NAME || e.range.getRow() < 2) return;
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const contactedCol = headers.indexOf(H.contacted) + 1;
  const dateCol = headers.indexOf(H.contactedDate) + 1;
  if (e.range.getColumn() !== contactedCol || !dateCol) return;

  const dateCell = sheet.getRange(e.range.getRow(), dateCol);
  if (e.value === 'Yes' && !dateCell.getValue()) {
    dateCell.setValue(new Date());
  }
}

function saveResume_(resume, name, received) {
  if (CONFIG.ALLOWED_FILE_TYPES.indexOf(resume.type) === -1) return null;
  const bytes = Utilities.base64Decode(resume.data);
  if (bytes.length > CONFIG.MAX_FILE_MB * 1024 * 1024) return null;

  const ext = (String(resume.name || '').match(/\.[a-z0-9]{2,5}$/i) || [''])[0];
  const stamp = Utilities.formatDate(received, 'Australia/Perth', 'yyyy-MM-dd');
  const fileName = String(name).replace(/[^\w\s-]/g, '').trim() + ' - Resume - ' + stamp + ext;
  const blob = Utilities.newBlob(bytes, resume.type, fileName);
  return DriveApp.getFolderById(CONFIG.RESUME_FOLDER_ID).createFile(blob);
}

function notifyRecruiter_(v, resumeFile) {
  const sheetUrl = 'https://docs.google.com/spreadsheets/d/' + CONFIG.SHEET_ID + '/edit';
  const rows = [
    ['Name', v[H.name]],
    ['Mobile', v[H.mobile]],
    ['Email', v[H.email]],
    ['Right to work in Australia', v[H.rightToWork]],
    ['Location', v[H.location] + ', ' + v[H.state]],
    ['Role or trade', v[H.role]],
    ['Years in trade', v[H.years]],
    ['Work arrangement', v[H.arrangement]],
    ['Rosters', v[H.rosters]],
    ['Tickets and licences', v[H.tickets]],
    ['Available from', v[H.available]],
    ['Notes', v[H.notes]],
    ['Came via', v[H.cameVia]]
  ];

  const table = rows
    .filter(function (r) { return r[1]; })
    .map(function (r) {
      return '<tr><td style="padding:6px 12px 6px 0;color:#5b6a72;vertical-align:top;white-space:nowrap">' +
        r[0] + '</td><td style="padding:6px 0;color:#303c41">' + escape_(r[1]) + '</td></tr>';
    }).join('');

  const html =
    '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#303c41">' +
    '<div style="border-top:4px solid #f18a2e;padding-top:12px;margin-bottom:12px">' +
    '<strong style="font-size:16px">New job enquiry from the AWE careers form</strong></div>' +
    '<table style="border-collapse:collapse">' + table + '</table>' +
    '<p style="margin-top:16px">' +
    (resumeFile ? 'Resume attached. ' : 'No resume uploaded. ') +
    'Reply to this email to contact the applicant directly.</p>' +
    '<p><a href="' + sheetUrl + '" style="color:#303c41">Open the applicant tracker</a> to mark them as contacted.</p>' +
    '</div>';

  const options = {
    htmlBody: html,
    replyTo: v[H.email],
    name: 'AWE Careers'
  };
  if (CONFIG.CC_EMAIL) options.cc = CONFIG.CC_EMAIL;
  if (resumeFile) options.attachments = [resumeFile.getBlob()];

  MailApp.sendEmail(
    CONFIG.RECRUITER_EMAIL,
    'New job enquiry: ' + v[H.name] + ' (' + v[H.role] + ')',
    'New job enquiry from ' + v[H.name] + '. Open the tracker: ' + sheetUrl,
    options
  );
}

// Stops typed values being treated as formulas in the sheet.
function clean_(value) {
  const s = String(value == null ? '' : value).trim().slice(0, 2000);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function list_(value) {
  return Array.isArray(value) ? value.join(', ') : (value || '');
}

function escape_(s) {
  return String(s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Run this once from the editor (select testSetup, click Run) to grant
 * permissions and check the email arrives. It adds a test row you can delete.
 */
function testSetup() {
  const fake = {
    postData: {
      contents: JSON.stringify({
        name: 'Test Applicant', rightToWork: 'Yes', mobile: '0400 000 000', email: CONFIG.RECRUITER_EMAIL,
        location: 'Kalgoorlie', state: 'WA', role: 'Boilermaker / welder', years: '5-10 years',
        arrangement: ['FIFO'], rosters: ['8/6'], tickets: ['White card', 'Working at heights'],
        available: 'Immediately', notes: 'Test submission, delete this row.',
        consent: true, src: 'direct', elapsed: 10000
      })
    }
  };
  Logger.log(doPost(fake).getContent());
}
