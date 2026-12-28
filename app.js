(() => {
  'use strict';

  const STORAGE_KEY = 'puzzle-journey-tracker-v1';
  const DATA_VERSION = 3;
  const PENCIL_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false"><path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  const DEFAULT_PUZZLES = [
    { id: 'puzzle-a', name: 'Puzzle A', pieces: 6 },
    { id: 'puzzle-b', name: 'Puzzle B', pieces: 5 },
    { id: 'puzzle-c', name: 'Puzzle C', pieces: 7 },
    { id: 'puzzle-d', name: 'Puzzle D', pieces: 5 },
    { id: 'puzzle-e', name: 'Puzzle E', pieces: 6 }
  ];
  const DEFAULT_SETTINGS = {
    eventDurationDays: 8,
    remainingDays: 8,
    maxLessonsPerDay: 3,
    piecesPerPuzzle: 9,
    duplicateThreshold: 5,
    duplicateProbability: 0.5
  };
  const state = loadState();
  state.editingDate = null;
  state.derived = recompute();
  let renamingId = null;
  let editingInventory = false;

  const $ = (id) => document.getElementById(id);
  const els = {
    completionPercent: $('completionPercent'), overallProgress: $('overallProgress'), completedPieces: $('completedPieces'), remainingPieces: $('remainingPieces'),
    probabilityPercent: $('probabilityPercent'), probabilityCaption: $('probabilityCaption'), mostLikelyDuplicates: $('mostLikelyDuplicates'), lessonOpportunities: $('lessonOpportunities'),
    lessonOpportunityDetail: $('lessonOpportunityDetail'), puzzleCount: $('puzzleCount'), puzzleCountDetail: $('puzzleCountDetail'), duplicateInventory: $('duplicateInventory'),
    duplicateProgressText: $('duplicateProgressText'), daysRemaining: $('daysRemaining'), eventDurationDetail: $('eventDurationDetail'), puzzleList: $('puzzleList'),
    historyBody: $('historyBody'), emptyHistory: $('emptyHistory'), scenarioSummary: $('scenarioSummary'), scenarioBody: $('scenarioBody'), comparisonList: $('comparisonList'),
    expectedNewPieces: $('expectedNewPieces'), expectedRemainingPieces: $('expectedRemainingPieces'), saveStatus: $('saveStatus'), dailyHint: $('dailyHint'), dailySubmit: $('dailySubmit'), cancelEditBtn: $('cancelEditBtn'),
    reportDate: $('reportDate'), reportLessons: $('reportLessons'), reportDuplicates: $('reportDuplicates'), eventDuration: $('eventDuration'), remainingDays: $('remainingDays'),
    lessonsPerDay: $('lessonsPerDay'), piecesPerPuzzle: $('piecesPerPuzzle'), duplicateThreshold: $('duplicateThreshold'), duplicateProbability: $('duplicateProbability'), duplicateProbabilityValue: $('duplicateProbabilityValue'),
    simProbability: $('simProbability'), simProbabilityValue: $('simProbabilityValue'), simLessonsPerDay: $('simLessonsPerDay'), simDays: $('simDays'), simInventory: $('simInventory'), simRemainingPieces: $('simRemainingPieces'),
    pendingPieces: $('pendingPieces'), pendingChip: $('pendingChip'), assignmentIntro: $('assignmentIntro'), assignmentList: $('assignmentList'),
    inventoryValueRow: $('inventoryValueRow'), editInventoryBtn: $('editInventoryBtn'), inventoryEditForm: $('inventoryEditForm'), inventoryEditInput: $('inventoryEditInput'),
    inventoryEditCancel: $('inventoryEditCancel'), inventoryEditHint: $('inventoryEditHint'), expectedCompletionProbability: $('expectedCompletionProbability')
  };

  initialize();

  function initialize() {
    els.reportDate.value = localDateString();
    bindEvents();
    render();
  }

  function bindEvents() {
    $('exportBtn').addEventListener('click', exportJson);
    $('importBtn').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', importJson);
    $('resetBtn').addEventListener('click', resetTracker);
    $('addPuzzleBtn').addEventListener('click', addPuzzle);
    $('dailyForm').addEventListener('submit', saveDailyReport);
    els.cancelEditBtn.addEventListener('click', cancelEdit);
    $('resetSimulationBtn').addEventListener('click', () => { state.projection = null; refresh(); });
    els.editInventoryBtn.addEventListener('click', startInventoryEdit);
    els.inventoryEditForm.addEventListener('submit', saveInventoryEdit);
    els.inventoryEditCancel.addEventListener('click', cancelInventoryEdit);
    els.inventoryEditInput.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); cancelInventoryEdit(); }
    });

    const settingInputs = [els.eventDuration, els.remainingDays, els.lessonsPerDay, els.piecesPerPuzzle, els.duplicateThreshold, els.duplicateProbability];
    settingInputs.forEach((input) => input.addEventListener('input', updateSettingsFromForm));
    const simulationInputs = [els.simProbability, els.simLessonsPerDay, els.simDays, els.simInventory, els.simRemainingPieces];
    simulationInputs.forEach((input) => input.addEventListener('input', updateProjectionFromForm));

    els.puzzleList.addEventListener('change', handlePuzzleChange);
    els.puzzleList.addEventListener('click', handlePuzzleClick);
    els.historyBody.addEventListener('click', handleHistoryClick);
    els.puzzleList.addEventListener('submit', handleRenameSubmit);
    els.puzzleList.addEventListener('keydown', handleRenameKeydown);
    els.assignmentList.addEventListener('click', handleAssignmentClick);
  }

  function refresh() {
    state.derived = recompute();
    persist();
    render();
  }

  function render() {
    state.derived = recompute();
    renderDashboard();
    renderPuzzles();
    renderAssignments();
    renderHistory();
    renderSettings();
    renderSimulator();
    renderScenarios();
    renderComparison();
  }

  function renderDashboard() {
    const d = state.derived;
    // The dashboard always reflects real tracker data; the What-If simulator only drives simulated panels.
    const actual = getActualInputs();
    const actualPercent = d.requiredPieces ? (d.completedPieces / d.requiredPieces) * 100 : 100;
    const opportunities = actual.days * actual.lessonsPerDay;
    const threshold = state.settings.duplicateThreshold;
    const model = calculateModel(opportunities, actual.probability, actual.inventory, actual.remainingPieces, threshold);
    els.completionPercent.textContent = formatPercentValue(actualPercent, 0);
    els.overallProgress.style.width = `${Math.min(100, actualPercent)}%`;
    els.completedPieces.textContent = `${formatNumber(d.completedPieces)} of ${formatNumber(d.requiredPieces)} pieces`;
    els.remainingPieces.textContent = `${formatNumber(d.remainingPieces)} remaining`;
    els.pendingPieces.textContent = d.pendingPieces ? `${formatNumber(d.pendingPieces)} pending · not yet placed on a puzzle` : '';
    els.pendingPieces.classList.toggle('hidden', !d.pendingPieces);
    els.probabilityPercent.textContent = formatPercent(model.completionProbability);
    els.probabilityCaption.textContent = d.pendingPieces ? 'Tracker values · pending counted once' : 'Based on current tracker values';
    els.mostLikelyDuplicates.textContent = `${formatNumber(model.mostLikely)} duplicate${model.mostLikely === 1 ? '' : 's'}`;
    els.lessonOpportunities.textContent = formatNumber(opportunities);
    els.lessonOpportunityDetail.textContent = `${formatNumber(actual.days)} days × ${formatNumber(actual.lessonsPerDay)}/day`;
    els.puzzleCount.textContent = `${d.completedPuzzles} / ${state.basePuzzles.length}`;
    els.puzzleCountDetail.textContent = `${d.incompletePuzzles} incomplete`;
    els.duplicateInventory.textContent = formatNumber(d.duplicateInventory);
    els.duplicateProgressText.textContent = `${formatNumber(d.duplicateInventory % threshold)} of ${formatNumber(threshold)} to guarantee`;
    els.daysRemaining.textContent = formatNumber(actual.days);
    els.eventDurationDetail.textContent = `of ${formatNumber(state.settings.eventDurationDays)}-day event`;
    renderInventoryEditor();
  }

  function renderInventoryEditor() {
    const max = Math.max(0, state.settings.duplicateThreshold - 1);
    els.inventoryEditInput.max = String(max);
    els.inventoryValueRow.classList.toggle('hidden', editingInventory);
    els.inventoryEditForm.classList.toggle('hidden', !editingInventory);
    if (!editingInventory) {
      els.inventoryEditHint.textContent = '';
      els.inventoryEditHint.classList.add('hidden');
    }
  }

  function startInventoryEdit() {
    editingInventory = true;
    const d = state.derived;
    els.inventoryEditInput.value = d.duplicateInventory;
    els.inventoryEditHint.textContent = '';
    els.inventoryEditHint.classList.add('hidden');
    renderInventoryEditor();
    els.inventoryEditInput.focus();
    els.inventoryEditInput.select();
  }

  function cancelInventoryEdit() {
    editingInventory = false;
    renderInventoryEditor();
    renderDashboard();
  }

  function saveInventoryEdit(event) {
    event.preventDefault();
    const threshold = state.settings.duplicateThreshold;
    const max = Math.max(0, threshold - 1);
    const raw = String(els.inventoryEditInput.value).trim();
    const value = Number(raw);
    const fail = (message) => {
      els.inventoryEditHint.textContent = message;
      els.inventoryEditHint.classList.remove('hidden');
      els.inventoryEditInput.focus();
    };
    if (raw === '' || !Number.isFinite(value) || !Number.isInteger(value)) return fail('Enter a whole number for the duplicate inventory.');
    if (value < 0) return fail('Duplicate inventory cannot be negative.');
    if (value > max) return fail(`Enter a value from 0 to ${max}. Reaching ${threshold} converts into a guaranteed piece through daily reports.`);
    const records = [...state.dailyRecords].sort((a, b) => a.date.localeCompare(b.date));
    const afterDate = records.length ? records[records.length - 1].date : null;
    const existing = state.inventoryOverrides.find((item) => item.afterDate === afterDate);
    if (existing) existing.value = value;
    else state.inventoryOverrides.push({ afterDate, value });
    editingInventory = false;
    refresh();
  }

  function renderPuzzles() {
    els.puzzleList.innerHTML = state.derived.puzzles.map((puzzle) => {
      const target = targetFor(puzzle);
      const percent = target ? Math.min(100, puzzle.pieces / target * 100) : 100;
      const done = puzzle.pieces >= target;
      const nameControl = puzzle.id === renamingId ? renameFormHtml(puzzle) : `<span class="puzzle-name-text">${escapeHtml(puzzle.name)}</span><button class="icon-button rename" data-action="rename-puzzle" data-id="${escapeHtml(puzzle.id)}" type="button" aria-label="Rename ${escapeHtml(puzzle.name)}" title="Rename puzzle">${PENCIL_ICON}</button>`;
      return `<div class="puzzle-row" data-id="${escapeHtml(puzzle.id)}">
        <div class="puzzle-name"><span class="puzzle-status ${done ? 'done' : ''}"></span>${nameControl}</div>
        <div class="puzzle-bar"><div class="progress-track"><div class="progress-fill green-fill" style="width:${percent}%"></div></div></div>
        <div class="puzzle-bar-label"><input class="puzzle-pieces" data-id="${escapeHtml(puzzle.id)}" type="number" min="0" max="1000000" step="1" value="${puzzle.pieces}" aria-label="Pieces completed for ${escapeHtml(puzzle.name)}"> / ${target}</div>
        <div class="puzzle-actions"><button class="icon-button delete" data-action="delete-puzzle" data-id="${escapeHtml(puzzle.id)}" type="button" aria-label="Remove ${escapeHtml(puzzle.name)}">×</button></div>
      </div>`;
    }).join('');
  }

  function renderHistory() {
    const records = [...state.dailyRecords].sort((a, b) => b.date.localeCompare(a.date));
    els.emptyHistory.classList.toggle('hidden', records.length > 0);
    els.historyBody.innerHTML = records.map((record) => `<tr>
      <td class="table-number">${formatDate(record.date)}</td><td>${record.lessons}</td><td>${record.duplicates}</td><td>${record.normalNew}</td><td>${record.guaranteedNew}</td><td class="table-number">${record.totalNew}</td>
      <td class="assign-cell">${placementSummary(record)}</td>
      <td><button class="history-edit" data-action="edit-record" data-date="${record.date}" type="button">Edit</button></td>
    </tr>`).join('');
  }

  function renderSettings() {
    els.eventDuration.value = state.settings.eventDurationDays;
    els.remainingDays.value = state.settings.remainingDays;
    els.lessonsPerDay.value = state.settings.maxLessonsPerDay;
    els.piecesPerPuzzle.value = state.settings.piecesPerPuzzle;
    els.duplicateThreshold.value = state.settings.duplicateThreshold;
    els.duplicateProbability.value = Math.round(state.settings.duplicateProbability * 100);
    els.duplicateProbabilityValue.textContent = `${Math.round(state.settings.duplicateProbability * 100)}%`;
  }

  function renderSimulator() {
    const projection = getProjectionInputs();
    els.simProbability.value = Math.round(projection.probability * 100);
    els.simProbabilityValue.textContent = `${Math.round(projection.probability * 100)}%`;
    els.simLessonsPerDay.value = projection.lessonsPerDay;
    els.simDays.value = projection.days;
    els.simInventory.value = projection.inventory;
    els.simRemainingPieces.value = projection.remainingPieces;
  }

  function renderScenarios() {
    const projection = getProjectionInputs();
    const n = projection.days * projection.lessonsPerDay;
    const model = calculateModel(n, projection.probability, projection.inventory, projection.remainingPieces, state.settings.duplicateThreshold);
    const rows = model.scenarios;
    els.scenarioSummary.innerHTML = `
      <div class="summary-item"><span>Most likely outcome</span><strong>${formatNumber(model.mostLikely)} duplicates</strong></div>
      <div class="summary-item"><span>Expected new pieces</span><strong>${formatDecimal(model.expectedNewPieces)}</strong></div>
      <div class="summary-item"><span>Expected pieces remaining</span><strong>${formatDecimal(model.expectedRemainingPieces)}</strong></div>`;
    els.expectedCompletionProbability.textContent = formatPercent(model.completionProbability);
    els.expectedNewPieces.textContent = formatDecimal(model.expectedNewPieces);
    els.expectedRemainingPieces.textContent = formatDecimal(model.expectedRemainingPieces);
    const maxRows = 250;
    const displayed = rows.length > maxRows ? sampleScenarios(rows, maxRows) : rows;
    els.scenarioBody.innerHTML = displayed.map((row) => `<tr class="${row.success ? 'success' : 'failure'}">
      <td class="table-number">${row.duplicates}</td><td>${formatPercent(row.probability)}</td><td>${row.normalNew}</td><td>${row.guaranteedNew}</td><td class="table-number">${row.totalNew}</td><td>${row.remainingPieces}</td>
      <td><span class="result-pill ${row.success ? 'success' : 'failure'}">${row.success ? 'Complete' : 'Short'}</span></td>
    </tr>`).join('');
    if (rows.length > maxRows) {
      els.scenarioBody.insertAdjacentHTML('beforeend', `<tr><td colspan="7" class="muted">Showing the first ${maxRows} outcomes for readability; the finish probability above includes all ${formatNumber(rows.length)} outcomes.</td></tr>`);
    }
  }

  function renderComparison() {
    const projection = getProjectionInputs();
    const n = projection.days * projection.lessonsPerDay;
    const probabilities = [.2, .3, .4, .5, .6];
    els.comparisonList.innerHTML = probabilities.map((probability) => {
      const model = calculateModel(n, probability, projection.inventory, projection.remainingPieces, state.settings.duplicateThreshold);
      const percent = model.completionProbability * 100;
      return `<div class="comparison-row"><span class="prob-label">${Math.round(probability * 100)}%</span><div class="comparison-bar"><span style="width:${percent}%"></span></div><span class="chance">${formatPercentValue(percent)}</span></div>`;
    }).join('');
  }

  function renameFormHtml(puzzle) {
    const name = escapeHtml(puzzle.name);
    return `<form class="rename-form" data-id="${escapeHtml(puzzle.id)}">
      <input class="rename-input" type="text" maxlength="60" value="${name}" aria-label="New name for ${name}" required>
      <button class="button button-primary" type="submit">Save</button>
      <button class="button button-ghost" type="button" data-action="cancel-rename">Cancel</button>
    </form>`;
  }

  function startRename(id) {
    renamingId = id;
    renderPuzzles();
    const input = els.puzzleList.querySelector('.rename-input');
    if (input) { input.focus(); input.select(); }
  }

  function handleRenameSubmit(event) {
    if (!event.target.classList || !event.target.classList.contains('rename-form')) return;
    event.preventDefault();
    const puzzle = state.basePuzzles.find((item) => item.id === event.target.dataset.id);
    const input = event.target.querySelector('.rename-input');
    const name = input ? input.value.trim().slice(0, 60) : '';
    renamingId = null;
    if (puzzle && name) puzzle.name = name;
    refresh();
  }

  function handleRenameKeydown(event) {
    if (event.key !== 'Escape' || !event.target.classList.contains('rename-input')) return;
    renamingId = null;
    renderPuzzles();
  }

  function renderAssignments() {
    const d = state.derived;
    const placed = placedByPuzzle();
    const pending = d.pendingPieces;
    els.pendingChip.textContent = `${formatNumber(pending)} pending`;
    if (!pending) els.assignmentIntro.textContent = 'No pending pieces. New rewards from saved daily reports appear here so you can place each one.';
    else if (d.incompletePuzzles === 0) els.assignmentIntro.textContent = 'Every puzzle is complete, so pending pieces have nowhere to go yet.';
    else els.assignmentIntro.textContent = 'Choose an incomplete puzzle for each pending piece. Completed puzzles are locked. Pieces you do not place stay pending.';
    els.assignmentList.innerHTML = d.puzzles.map((puzzle) => {
      const target = targetFor(puzzle);
      const done = puzzle.pieces >= target;
      const percent = target ? Math.min(100, puzzle.pieces / target * 100) : 100;
      const fromRewards = placed[puzzle.id] || 0;
      const id = escapeHtml(puzzle.id);
      const name = escapeHtml(puzzle.name);
      return `<div class="assign-row${done ? ' is-complete' : ''}">
        <div class="assign-name"><span class="puzzle-status ${done ? 'done' : ''}"></span><span>${name}</span></div>
        <div class="progress-track assign-track"><div class="progress-fill green-fill" style="width:${percent}%"></div></div>
        <div class="assign-meta">${formatNumber(puzzle.pieces)} / ${formatNumber(target)} · ${done ? 'Complete' : `${formatNumber(target - puzzle.pieces)} left`}${fromRewards ? `<span class="assign-placed">${formatNumber(fromRewards)} placed from rewards</span>` : ''}</div>
        <div class="assign-actions">
          <button class="button button-primary button-small" data-action="assign-piece" data-id="${id}" type="button" ${done || !pending ? 'disabled' : ''}>Assign piece</button>
          <button class="button button-ghost button-small" data-action="unassign-piece" data-id="${id}" type="button" title="Return one piece from this puzzle to pending" ${fromRewards ? '' : 'disabled'}>Unassign</button>
        </div>
      </div>`;
    }).join('');
  }

  function placedByPuzzle() {
    const totals = {};
    for (const record of state.dailyRecords) {
      for (const [id, count] of Object.entries(record.assignments)) totals[id] = (totals[id] || 0) + count;
    }
    return totals;
  }

  function handleAssignmentClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button || button.disabled) return;
    if (button.dataset.action === 'assign-piece') assignPiece(button.dataset.id);
    if (button.dataset.action === 'unassign-piece') unassignPiece(button.dataset.id);
  }

  // Places one pending piece on a puzzle. The oldest pending report gives up its piece first.
  function assignPiece(puzzleId) {
    const d = state.derived;
    const puzzle = d.puzzles.find((item) => item.id === puzzleId);
    if (!puzzle || d.pendingPieces <= 0 || isComplete(puzzle)) return;
    const record = [...state.dailyRecords].sort((a, b) => a.date.localeCompare(b.date)).find((item) => item.pending > 0);
    if (!record) return;
    record.assignments[puzzleId] = (record.assignments[puzzleId] || 0) + 1;
    refresh();
  }

  // Returns one piece from this puzzle to pending. The most recent report gives it back first.
  function unassignPiece(puzzleId) {
    const record = [...state.dailyRecords].sort((a, b) => b.date.localeCompare(a.date)).find((item) => (item.assignments[puzzleId] || 0) > 0);
    if (!record) return;
    record.assignments[puzzleId] -= 1;
    if (!record.assignments[puzzleId]) delete record.assignments[puzzleId];
    refresh();
  }

  function placementSummary(record) {
    const parts = Object.entries(record.assignments).map(([id, count]) => {
      const puzzle = state.basePuzzles.find((item) => item.id === id);
      return `${escapeHtml(puzzle ? puzzle.name : 'Removed puzzle')} +${formatNumber(count)}`;
    });
    if (record.pending > 0) parts.push(`<span class="pending-text">${formatNumber(record.pending)} pending</span>`);
    return parts.length ? parts.join(' · ') : '<span class="none">—</span>';
  }

  function updateSettingsFromForm() {
    state.settings.eventDurationDays = readInt(els.eventDuration, state.settings.eventDurationDays, 1, 3650);
    state.settings.remainingDays = readInt(els.remainingDays, state.settings.remainingDays, 0, 3650);
    state.settings.maxLessonsPerDay = readInt(els.lessonsPerDay, state.settings.maxLessonsPerDay, 0, 1000);
    state.settings.piecesPerPuzzle = readInt(els.piecesPerPuzzle, state.settings.piecesPerPuzzle, 1, 1000000);
    state.settings.duplicateThreshold = readInt(els.duplicateThreshold, state.settings.duplicateThreshold, 1, 1000000);
    state.settings.duplicateProbability = readFloat(els.duplicateProbability, state.settings.duplicateProbability, 0, 1, 100);
    refresh();
  }

  function updateProjectionFromForm() {
    state.projection = {
      probability: readFloat(els.simProbability, .5, 0, 1, 100),
      lessonsPerDay: readInt(els.simLessonsPerDay, state.settings.maxLessonsPerDay, 0, 1000),
      days: readInt(els.simDays, state.settings.remainingDays, 0, 3650),
      inventory: readInt(els.simInventory, state.derived.duplicateInventory, 0, 100000000),
      remainingPieces: readInt(els.simRemainingPieces, netRemaining(state.derived), 0, 100000000)
    };
    refresh();
  }

  function handlePuzzleChange(event) {
    if (!event.target.classList.contains('puzzle-pieces')) return;
    const id = event.target.dataset.id;
    const puzzle = state.basePuzzles.find((item) => item.id === id);
    if (!puzzle) return;
    puzzle.pieces = readInt(event.target, puzzle.pieces, 0, 100000000);
    refresh();
  }

  function handlePuzzleClick(event) {
    const renameButton = event.target.closest('[data-action="rename-puzzle"]');
    if (renameButton) { startRename(renameButton.dataset.id); return; }
    if (event.target.closest('[data-action="cancel-rename"]')) { renamingId = null; renderPuzzles(); return; }
    const button = event.target.closest('[data-action="delete-puzzle"]');
    if (!button) return;
    if (state.basePuzzles.length <= 1) { window.alert('Keep at least one puzzle in the tracker.'); return; }
    const puzzle = state.basePuzzles.find((item) => item.id === button.dataset.id);
    if (!puzzle || !window.confirm(`Remove ${puzzle.name}? Its recorded progress will be removed, and any pieces placed on it return to pending.`)) return;
    state.basePuzzles = state.basePuzzles.filter((item) => item.id !== puzzle.id);
    renamingId = null;
    refresh();
  }

  function addPuzzle() {
    const defaultName = `Puzzle ${String.fromCharCode(65 + state.basePuzzles.length)}`;
    const name = window.prompt('Name this puzzle:', defaultName);
    if (name === null) return;
    const cleanName = name.trim().slice(0, 60) || defaultName;
    state.basePuzzles.push({ id: `puzzle-${Date.now()}-${Math.random().toString(16).slice(2)}`, name: cleanName, pieces: 0 });
    refresh();
  }

  function saveDailyReport(event) {
    event.preventDefault();
    const date = els.reportDate.value;
    const lessons = readInt(els.reportLessons, -1, 0, 1000000);
    const duplicates = readInt(els.reportDuplicates, -1, 0, 1000000);
    if (!date || lessons < 0 || duplicates < 0) { setDailyHint('Enter a valid date, lesson count, and duplicate count.', true); return; }
    if (duplicates > lessons) { setDailyHint('Duplicate rewards cannot exceed lessons completed.', true); return; }
    const existing = state.dailyRecords.find((record) => record.date === date);
    const editedRecord = state.editingDate ? state.dailyRecords.find((record) => record.date === state.editingDate) : null;
    if (existing && existing !== editedRecord) { setDailyHint('That date already has a report. Choose Edit in the table to correct it.', true); return; }
    const record = { date, lessons, duplicates, normalNew: lessons - duplicates, guaranteedNew: 0, totalNew: lessons - duplicates };
    if (editedRecord) Object.assign(editedRecord, record); else if (existing) Object.assign(existing, record); else state.dailyRecords.push(record);
    state.editingDate = null;
    els.reportDate.value = localDateString();
    els.reportLessons.value = '';
    els.reportDuplicates.value = '';
    els.dailySubmit.textContent = 'Save report';
    els.cancelEditBtn.classList.add('hidden');
    refresh();
    const saved = state.dailyRecords.find((record) => record.date === date);
    setDailyHint(saved && saved.pending > 0 ? `Report saved. ${formatNumber(saved.pending)} new piece${saved.pending === 1 ? '' : 's'} waiting in Piece assignment.` : 'Report saved. Dependent rewards and puzzle progress were recalculated.', false);
  }

  function handleHistoryClick(event) {
    const button = event.target.closest('[data-action="edit-record"]');
    if (!button) return;
    const record = state.dailyRecords.find((item) => item.date === button.dataset.date);
    if (!record) return;
    state.editingDate = record.date;
    els.reportDate.value = record.date;
    els.reportLessons.value = record.lessons;
    els.reportDuplicates.value = record.duplicates;
    els.dailySubmit.textContent = 'Update report';
    els.cancelEditBtn.classList.remove('hidden');
    setDailyHint(`Editing ${formatDate(record.date)}. Save to recalculate all later records.`, false);
    els.reportDate.focus();
  }

  function cancelEdit() {
    state.editingDate = null;
    els.reportDate.value = localDateString();
    els.reportLessons.value = '';
    els.reportDuplicates.value = '';
    els.dailySubmit.textContent = 'Save report';
    els.cancelEditBtn.classList.add('hidden');
    setDailyHint('A day can only be reported once. Edit the existing row to correct it.', false);
  }

  function setDailyHint(message, isError) {
    els.dailyHint.textContent = message;
    els.dailyHint.style.color = isError ? 'var(--red)' : '';
  }

  function exportJson() {
    const payload = {
      app: 'Puzzle Journey Tracker', version: DATA_VERSION, exportedAt: new Date().toISOString(),
      settings: state.settings, basePuzzles: state.basePuzzles, duplicateInventory: state.baseDuplicateInventory,
      dailyRecords: state.dailyRecords, projection: state.projection, inventoryOverrides: state.inventoryOverrides
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `puzzle-journey-${localDateString()}.json`; link.click();
    URL.revokeObjectURL(url);
    els.saveStatus.textContent = 'Export ready';
    window.setTimeout(() => { els.saveStatus.textContent = 'Saved locally'; }, 2200);
  }

  function importJson(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        const normalized = normalizeState(imported);
        if (!window.confirm('Import this tracker backup? Your current local data will be replaced.')) return;
        Object.assign(state, normalized);
        state.editingDate = null;
        renamingId = null;
        editingInventory = false;
        els.reportDate.value = localDateString();
        els.reportLessons.value = '';
        els.reportDuplicates.value = '';
        els.dailySubmit.textContent = 'Save report';
        els.cancelEditBtn.classList.add('hidden');
        refresh();
      } catch (error) {
        window.alert(`Import failed: ${error.message}`);
      } finally { event.target.value = ''; }
    };
    reader.onerror = () => { window.alert('Could not read that file.'); event.target.value = ''; };
    reader.readAsText(file);
  }

  function resetTracker() {
    if (!window.confirm('Reset all puzzles, daily history, and settings to the example journey?')) return;
    const fresh = defaultState();
    Object.keys(state).forEach((key) => delete state[key]);
    Object.assign(state, fresh);
    state.editingDate = null;
    renamingId = null;
    editingInventory = false;
    els.reportDate.value = localDateString();
    els.reportLessons.value = '';
    els.reportDuplicates.value = '';
    els.dailySubmit.textContent = 'Save report';
    els.cancelEditBtn.classList.add('hidden');
    refresh();
  }

  function recompute() {
    const puzzles = clone(state.basePuzzles);
    const byId = new Map(puzzles.map((puzzle) => [puzzle.id, puzzle]));
    const threshold = state.settings.duplicateThreshold;
    let duplicateInventory = state.baseDuplicateInventory;
    // Manual edits are anchored after a report date (or before all reports) so earlier report
    // conversions stay intact while the carried inventory and later reports start from the edit.
    const overrides = normalizeOverrides(state.inventoryOverrides).sort((a, b) => {
      const left = a.afterDate || '';
      const right = b.afterDate || '';
      return left.localeCompare(right);
    });
    let overrideIndex = 0;
    const applyNextOverride = () => {
      duplicateInventory = Math.max(0, toInt(overrides[overrideIndex].value, 0, 0, 100000000)) % threshold;
      overrideIndex += 1;
    };
    while (overrideIndex < overrides.length && overrides[overrideIndex].afterDate === null) applyNextOverride();
    let pendingPieces = 0;
    const records = [...state.dailyRecords].sort((a, b) => a.date.localeCompare(b.date));
    const recalculated = [];
    for (const source of records) {
      while (overrideIndex < overrides.length && overrides[overrideIndex].afterDate !== null && source.date > overrides[overrideIndex].afterDate) applyNextOverride();
      const lessons = Math.max(0, toInt(source.lessons, 0));
      const duplicates = Math.min(lessons, Math.max(0, toInt(source.duplicates, 0)));
      const normalNew = lessons - duplicates;
      duplicateInventory += duplicates;
      const guaranteedNew = Math.floor(duplicateInventory / threshold);
      duplicateInventory %= threshold;
      const totalNew = normalNew + guaranteedNew;
      // Placements are kept only while their puzzle exists and the report still has that many new pieces.
      const assignments = sanitizeAssignments(source.assignments, byId, totalNew);
      let placed = 0;
      for (const [id, count] of Object.entries(assignments)) { byId.get(id).pieces += count; placed += count; }
      const pending = totalNew - placed;
      pendingPieces += pending;
      recalculated.push({ date: source.date, lessons, duplicates, normalNew, guaranteedNew, totalNew, assignments, pending });
    }
    while (overrideIndex < overrides.length) applyNextOverride();
    state.dailyRecords = recalculated;
    const requiredPieces = puzzles.reduce((sum, puzzle) => sum + targetFor(puzzle), 0);
    const completedPieces = puzzles.reduce((sum, puzzle) => sum + Math.min(puzzle.pieces, targetFor(puzzle)), 0);
    const completedPuzzles = puzzles.filter((puzzle) => isComplete(puzzle)).length;
    return { puzzles, duplicateInventory, requiredPieces, completedPieces, remainingPieces: Math.max(0, requiredPieces - completedPieces), completedPuzzles, incompletePuzzles: puzzles.length - completedPuzzles, pendingPieces };
  }

  function targetFor(puzzle) { return Math.max(state.settings.piecesPerPuzzle, puzzle.pieces); }
  function isComplete(puzzle) { return puzzle.pieces >= targetFor(puzzle); }
  // Pending pieces are already obtained, so they reduce the pieces the calculator still has to find.
  function netRemaining(d) { return Math.max(0, d.remainingPieces - d.pendingPieces); }

  function normalizeAssignments(raw) {
    const result = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
    for (const [id, count] of Object.entries(raw)) {
      const number = toInt(count, 0, 0, 1000000);
      if (number > 0) result[String(id)] = number;
    }
    return result;
  }

  function normalizeOverrides(raw) {
    const source = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
    return source.filter((item) => item && typeof item === 'object').map((item) => ({
      afterDate: typeof item.afterDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.afterDate) ? item.afterDate : null,
      value: toInt(item.value, 0, 0, 100000000)
    }));
  }

  function sanitizeAssignments(raw, byId, totalNew) {
    const result = {};
    let budget = Math.max(0, totalNew);
    for (const [id, count] of Object.entries(normalizeAssignments(raw))) {
      if (!byId.has(id) || budget <= 0) continue;
      const take = Math.min(count, budget);
      result[id] = take;
      budget -= take;
    }
    return result;
  }

  // Before version 2, new pieces were filled top to bottom on every recalculation. Replaying that rule once
  // keeps existing progress identical and stores it as explicit placements that can be changed afterwards.
  function migrateLegacyPlacements(basePuzzles, records, inventory, settings) {
    const puzzles = basePuzzles.map((puzzle) => ({ id: puzzle.id, pieces: puzzle.pieces }));
    let duplicateInventory = inventory;
    for (const record of [...records].sort((a, b) => a.date.localeCompare(b.date))) {
      const lessons = Math.max(0, record.lessons);
      const duplicates = Math.min(lessons, Math.max(0, record.duplicates));
      duplicateInventory += duplicates;
      const guaranteedNew = Math.floor(duplicateInventory / settings.duplicateThreshold);
      duplicateInventory %= settings.duplicateThreshold;
      let remaining = lessons - duplicates + guaranteedNew;
      record.assignments = {};
      for (const puzzle of puzzles) {
        const add = Math.min(remaining, Math.max(0, Math.max(settings.piecesPerPuzzle, puzzle.pieces) - puzzle.pieces));
        if (add > 0) { puzzle.pieces += add; record.assignments[puzzle.id] = add; remaining -= add; }
        if (remaining <= 0) break;
      }
    }
  }

  function calculateModel(n, probability, inventory, remainingPieces, threshold) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    probability = Math.min(1, Math.max(0, Number(probability) || 0));
    inventory = Math.max(0, Math.floor(Number(inventory) || 0));
    remainingPieces = Math.max(0, Math.floor(Number(remainingPieces) || 0));
    threshold = Math.max(1, Math.floor(Number(threshold) || 1));
    const probabilities = binomialProbabilities(n, probability);
    const scenarios = probabilities.map((prob, duplicates) => {
      const normalNew = n - duplicates;
      const guaranteedNew = Math.floor((inventory + duplicates) / threshold);
      const totalNew = normalNew + guaranteedNew;
      const remaining = Math.max(0, remainingPieces - totalNew);
      return { duplicates, probability: prob, normalNew, guaranteedNew, totalNew, remainingPieces: remaining, success: remaining === 0 };
    });
    const completionProbability = scenarios.reduce((sum, row) => sum + (row.success ? row.probability : 0), 0);
    const expectedNewPieces = scenarios.reduce((sum, row) => sum + row.probability * row.totalNew, 0);
    const expectedRemainingPieces = scenarios.reduce((sum, row) => sum + row.probability * row.remainingPieces, 0);
    let mostLikely = 0;
    for (const row of scenarios) if (row.probability > scenarios[mostLikely].probability) mostLikely = row.duplicates;
    return { scenarios, completionProbability: Math.min(1, Math.max(0, completionProbability)), expectedNewPieces, expectedRemainingPieces, mostLikely };
  }

  function binomialProbabilities(n, p) {
    if (p === 0) return Array.from({ length: n + 1 }, (_, k) => k === 0 ? 1 : 0);
    if (p === 1) return Array.from({ length: n + 1 }, (_, k) => k === n ? 1 : 0);
    const logs = new Array(n + 1);
    logs[0] = n * Math.log1p(-p);
    const logOdds = Math.log(p) - Math.log1p(-p);
    let maxLog = logs[0];
    for (let k = 1; k <= n; k++) {
      logs[k] = logs[k - 1] + Math.log(n - k + 1) - Math.log(k) + logOdds;
      if (logs[k] > maxLog) maxLog = logs[k];
    }
    const weights = logs.map((value) => Math.exp(value - maxLog));
    const sum = weights.reduce((total, value) => total + value, 0);
    return weights.map((value) => value / sum);
  }

  function getActualInputs() {
    const d = state.derived || recompute();
    return { probability: state.settings.duplicateProbability, lessonsPerDay: state.settings.maxLessonsPerDay, days: state.settings.remainingDays, inventory: d.duplicateInventory, remainingPieces: netRemaining(d) };
  }

  function getProjectionInputs() {
    if (state.projection) return { ...state.projection };
    return getActualInputs();
  }

  function defaultState() {
    return { settings: { ...DEFAULT_SETTINGS }, basePuzzles: clone(DEFAULT_PUZZLES), baseDuplicateInventory: 3, dailyRecords: [], projection: null, inventoryOverrides: [] };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeState(JSON.parse(raw)) : defaultState();
    } catch (error) { return defaultState(); }
  }

  function normalizeState(raw) {
    const settings = { ...DEFAULT_SETTINGS, ...(raw && raw.settings ? raw.settings : {}) };
    settings.eventDurationDays = toInt(settings.eventDurationDays, DEFAULT_SETTINGS.eventDurationDays, 1, 3650);
    settings.remainingDays = toInt(settings.remainingDays, DEFAULT_SETTINGS.remainingDays, 0, 3650);
    settings.maxLessonsPerDay = toInt(settings.maxLessonsPerDay, DEFAULT_SETTINGS.maxLessonsPerDay, 0, 1000);
    settings.piecesPerPuzzle = toInt(settings.piecesPerPuzzle, DEFAULT_SETTINGS.piecesPerPuzzle, 1, 1000000);
    settings.duplicateThreshold = toInt(settings.duplicateThreshold, DEFAULT_SETTINGS.duplicateThreshold, 1, 1000000);
    settings.duplicateProbability = toFloat(settings.duplicateProbability, DEFAULT_SETTINGS.duplicateProbability, 0, 1);
    const sourcePuzzles = Array.isArray(raw && raw.basePuzzles) ? raw.basePuzzles : DEFAULT_PUZZLES;
    const basePuzzles = sourcePuzzles.map((puzzle, index) => ({ id: String(puzzle.id || `puzzle-${index + 1}`), name: String(puzzle.name || `Puzzle ${index + 1}`).slice(0, 60), pieces: toInt(puzzle.pieces, 0, 0, 100000000) }));
    if (!basePuzzles.length) basePuzzles.push({ id: 'puzzle-a', name: 'Puzzle A', pieces: 0 });
    const dailyRecords = Array.isArray(raw && raw.dailyRecords) ? raw.dailyRecords.filter((record) => record && /^\d{4}-\d{2}-\d{2}$/.test(record.date)).map((record) => ({ date: record.date, lessons: toInt(record.lessons, 0, 0, 1000000), duplicates: toInt(record.duplicates, 0, 0, 1000000), assignments: normalizeAssignments(record.assignments), normalNew: 0, guaranteedNew: 0, totalNew: 0, pending: 0 })) : [];
    const uniqueRecords = [...new Map(dailyRecords.map((record) => [record.date, record])).values()];
    const projection = raw && raw.projection ? {
      probability: toFloat(raw.projection.probability, settings.duplicateProbability, 0, 1),
      lessonsPerDay: toInt(raw.projection.lessonsPerDay, settings.maxLessonsPerDay, 0, 1000), days: toInt(raw.projection.days, settings.remainingDays, 0, 3650),
      inventory: toInt(raw.projection.inventory, 0, 0, 100000000), remainingPieces: toInt(raw.projection.remainingPieces, 0, 0, 100000000)
    } : null;
    const baseDuplicateInventory = toInt(raw && (raw.baseDuplicateInventory ?? raw.duplicateInventory), 3, 0, 100000000);
    const rawOverrides = raw && (raw.inventoryOverrides ?? raw.inventoryOverride);
    const inventoryOverrides = normalizeOverrides(rawOverrides);
    if (!(raw && raw.version >= 2)) migrateLegacyPlacements(basePuzzles, uniqueRecords, baseDuplicateInventory, settings);
    return { settings, basePuzzles, baseDuplicateInventory, dailyRecords: uniqueRecords, projection, inventoryOverrides, derived: null };
  }

  function persist() {
    try {
      const serializable = { version: DATA_VERSION, settings: state.settings, basePuzzles: state.basePuzzles, baseDuplicateInventory: state.baseDuplicateInventory, dailyRecords: state.dailyRecords.map((record) => ({ date: record.date, lessons: record.lessons, duplicates: record.duplicates, assignments: record.assignments })), projection: state.projection, inventoryOverrides: state.inventoryOverrides };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
      els.saveStatus.textContent = 'Saved locally';
    } catch (error) { els.saveStatus.textContent = 'Local save unavailable'; }
  }

  function readInt(input, fallback, min, max) { return toInt(input.value, fallback, min, max); }
  function readFloat(input, fallback, min, max, scale = 1) { return toFloat(Number(input.value) / scale, fallback, min, max); }
  function toInt(value, fallback, min = -Infinity, max = Infinity) { const number = Number(value); return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.floor(number))) : fallback; }
  function toFloat(value, fallback, min = -Infinity, max = Infinity) { const number = Number(value); return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback; }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function formatNumber(value) { return new Intl.NumberFormat().format(Math.round(value)); }
  function formatDecimal(value) { return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value); }
  function formatPercent(value, decimals = 2) { const number = Math.max(0, Math.min(1, Number(value) || 0)); const percent = number * 100; if (percent > 0 && percent < .01) return '<0.01%'; return `${percent.toFixed(decimals)}%`; }
  function formatPercentValue(value, decimals = 2) { const percent = Math.max(0, Number(value) || 0); if (percent > 0 && percent < .01) return '<0.01%'; return `${percent.toFixed(decimals)}%`; }
  function formatDate(value) { const date = new Date(`${value}T00:00:00`); return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }
  function localDateString() { const now = new Date(); const offset = now.getTimezoneOffset(); return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10); }
  function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }
  function sampleScenarios(rows, maxRows) { const step = Math.ceil(rows.length / maxRows); return rows.filter((_, index) => index % step === 0 || index === rows.length - 1); }
})();
