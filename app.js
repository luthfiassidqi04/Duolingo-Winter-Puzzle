(() => {
  'use strict';

  const STORAGE_KEY = 'puzzle-journey-tracker-v1';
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
  resetUiState();
  state.derived = recompute();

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
    pendingLine: $('pendingLine'), pendingCount: $('pendingCount'), pendingAssignBtn: $('pendingAssignBtn'), simPendingNote: $('simPendingNote'),
    assignmentPanel: $('assignmentPanel'), assignmentBody: $('assignmentBody'), assignmentPendingChip: $('assignmentPendingChip')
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

    const settingInputs = [els.eventDuration, els.remainingDays, els.lessonsPerDay, els.piecesPerPuzzle, els.duplicateThreshold, els.duplicateProbability];
    settingInputs.forEach((input) => input.addEventListener('input', updateSettingsFromForm));
    const simulationInputs = [els.simProbability, els.simLessonsPerDay, els.simDays, els.simInventory, els.simRemainingPieces];
    simulationInputs.forEach((input) => input.addEventListener('input', updateProjectionFromForm));

    els.puzzleList.addEventListener('change', handlePuzzleChange);
    els.puzzleList.addEventListener('click', handlePuzzleClick);
    els.puzzleList.addEventListener('input', handlePuzzleInput);
    els.puzzleList.addEventListener('keydown', handlePuzzleKeydown);
    els.historyBody.addEventListener('click', handleHistoryClick);
    els.assignmentBody.addEventListener('click', handleAssignmentClick);
    els.pendingAssignBtn.addEventListener('click', scrollToAssignment);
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
    renderHistory();
    renderAssignment();
    renderSettings();
    renderSimulator();
    renderScenarios();
    renderComparison();
  }

  function renderDashboard() {
    const d = state.derived;
    const projection = getProjectionInputs();
    const actualPercent = d.requiredPieces ? (d.completedPieces / d.requiredPieces) * 100 : 100;
    const opportunities = projection.days * projection.lessonsPerDay;
    const model = calculateModel(opportunities, projection.probability, projection.inventory, projection.remainingPieces, state.settings.duplicateThreshold, d.pendingPieces);
    const incompleteNames = d.puzzles.filter((puzzle) => puzzle.pieces < targetForPuzzle(puzzle)).map((puzzle) => puzzle.name);
    const caption = state.projection ? 'What-if projection is active' : 'Based on current tracker values';
    els.completionPercent.textContent = formatPercentValue(actualPercent, 0);
    els.overallProgress.style.width = `${Math.min(100, actualPercent)}%`;
    els.completedPieces.textContent = `${formatNumber(d.completedPieces)} of ${formatNumber(d.requiredPieces)} pieces`;
    els.remainingPieces.textContent = `${formatNumber(d.remainingPieces)} remaining`;
    els.pendingLine.classList.toggle('hidden', d.pendingPieces === 0);
    els.pendingCount.textContent = `${formatNumber(d.pendingPieces)} pending`;
    els.probabilityPercent.textContent = formatPercent(model.completionProbability);
    els.probabilityCaption.textContent = d.pendingPieces ? `${caption} · ${formatNumber(d.pendingPieces)} pending counted` : caption;
    els.mostLikelyDuplicates.textContent = `${formatNumber(model.mostLikely)} duplicate${model.mostLikely === 1 ? '' : 's'}`;
    els.lessonOpportunities.textContent = formatNumber(opportunities);
    els.lessonOpportunityDetail.textContent = `${formatNumber(projection.days)} days × ${formatNumber(projection.lessonsPerDay)}/day`;
    els.puzzleCount.textContent = `${d.completedPuzzles} / ${state.basePuzzles.length}`;
    els.puzzleCountDetail.textContent = incompleteNames.length ? `${d.incompletePuzzles} incomplete · ${incompleteNames.join(', ')}` : 'All complete';
    els.puzzleCountDetail.title = incompleteNames.join(', ');
    els.duplicateInventory.textContent = formatNumber(projection.inventory);
    const threshold = state.settings.duplicateThreshold;
    els.duplicateProgressText.textContent = `${formatNumber(projection.inventory % threshold)} of ${formatNumber(threshold)} to guarantee`;
    els.daysRemaining.textContent = formatNumber(projection.days);
    els.eventDurationDetail.textContent = `of ${formatNumber(state.settings.eventDurationDays)}-day event`;
  }

  function renderPuzzles() {
    els.puzzleList.innerHTML = state.derived.puzzles.map((puzzle) => {
      const target = targetForPuzzle(puzzle);
      const percent = target ? Math.min(100, puzzle.pieces / target * 100) : 100;
      const done = puzzle.pieces >= target;
      const id = escapeHtml(puzzle.id);
      const status = `<span class="puzzle-status ${done ? 'done' : ''}"></span>`;
      const renaming = state.renamingId === puzzle.id;
      const nameCell = renaming
        ? `<div class="puzzle-name editing">${status}<input class="puzzle-rename-input${state.renameError ? ' invalid' : ''}" data-id="${id}" type="text" maxlength="60" value="${escapeHtml(state.renameDraft)}" aria-label="Puzzle name" aria-invalid="${state.renameError ? 'true' : 'false'}"><button class="icon-button save" data-action="save-rename" data-id="${id}" type="button" aria-label="Save puzzle name">✓</button><button class="icon-button" data-action="cancel-rename" data-id="${id}" type="button" aria-label="Cancel rename">✕</button></div>${state.renameError ? `<p class="rename-error">${escapeHtml(state.renameError)}</p>` : ''}`
        : `<div class="puzzle-name">${status}<span class="puzzle-title" title="${escapeHtml(puzzle.name)}">${escapeHtml(puzzle.name)}</span><button class="icon-button rename" data-action="start-rename" data-id="${id}" type="button" aria-label="Rename ${escapeHtml(puzzle.name)}" title="Rename puzzle">✎</button></div>`;
      return `<div class="puzzle-row${renaming ? ' editing' : ''}" data-id="${id}">
        <div class="puzzle-name-cell">${nameCell}</div>
        <div class="puzzle-bar"><div class="progress-track"><div class="progress-fill green-fill" style="width:${percent}%"></div></div></div>
        <div class="puzzle-bar-label"><input class="puzzle-pieces" data-id="${id}" type="number" min="0" max="1000000" step="1" value="${puzzle.pieces}" aria-label="Pieces completed for ${escapeHtml(puzzle.name)}"> / ${target}</div>
        <div class="puzzle-actions"><button class="icon-button delete" data-action="delete-puzzle" data-id="${id}" type="button" aria-label="Remove ${escapeHtml(puzzle.name)}">×</button></div>
      </div>`;
    }).join('');
  }

  function renderHistory() {
    const views = [...state.derived.recordViews].sort((a, b) => b.date.localeCompare(a.date));
    els.emptyHistory.classList.toggle('hidden', views.length > 0);
    els.historyBody.innerHTML = views.map((view) => {
      const applied = view.slots.filter((slot) => slot.applied).map((slot) => escapeHtml(puzzleName(slot.puzzleId)));
      const assigned = view.totalNew === 0
        ? '<span class="muted">—</span>'
        : `${applied.length ? `<span class="assigned-names">${applied.join(', ')}</span>` : ''}${view.pendingNew ? `<span class="pending-chip">${view.pendingNew} pending</span>` : ''}`;
      const date = escapeHtml(view.date);
      return `<tr>
        <td class="table-number">${formatDate(view.date)}</td><td>${view.lessons}</td><td>${view.duplicates}</td><td>${view.normalNew}</td><td>${view.guaranteedNew}</td><td class="table-number">${view.totalNew}</td>
        <td class="assigned-cell">${assigned}</td>
        <td class="history-actions"><button class="history-edit" data-action="edit-record" data-date="${date}" type="button">Edit</button>${view.totalNew ? `<button class="history-edit" data-action="assign-record" data-date="${date}" type="button">Assign</button>` : ''}</td>
      </tr>`;
    }).join('');
  }

  function renderAssignment() {
    const d = state.derived;
    const groups = d.recordViews.filter((view) => view.pendingNew > 0 || view.date === state.assigningDate).sort((a, b) => b.date.localeCompare(a.date));
    els.assignmentPanel.classList.toggle('hidden', groups.length === 0);
    els.assignmentPendingChip.textContent = `${formatNumber(d.pendingPieces)} pending`;
    els.assignmentBody.innerHTML = groups.map(renderAssignmentGroup).join('');
  }

  function renderAssignmentGroup(view) {
    const date = escapeHtml(view.date);
    const rewards = [];
    if (view.normalNew) rewards.push(`<span class="reward-tag normal">${view.normalNew} normal</span>`);
    if (view.guaranteedNew) rewards.push(`<span class="reward-tag guaranteed">${view.guaranteedNew} guaranteed</span>`);
    const status = view.pendingNew ? `<span class="pending-chip">${view.pendingNew} pending</span>` : '<span class="assigned-chip">All assigned</span>';
    const actions = `${view.pendingNew ? `<button class="button button-ghost" data-action="auto-assign" data-date="${date}" type="button">Auto-assign pending</button>` : ''}${view.date === state.assigningDate ? `<button class="button button-ghost" data-action="close-assign" data-date="${date}" type="button">Done</button>` : ''}`;
    const slots = view.slots.map((slot) => {
      const label = slot.applied ? `Assigned to ${puzzleName(slot.puzzleId)} · now ${slot.after.pieces}/${slot.after.target}`
        : slot.blocked === 'full' ? `Pending · ${puzzleName(slot.puzzleId)} is full`
        : slot.blocked === 'missing' ? 'Pending · that puzzle was removed'
        : 'Pending · choose a puzzle';
      const options = slot.options.map((option) => {
        const selected = slot.applied && slot.puzzleId === option.id;
        const blocked = !slot.applied && slot.puzzleId === option.id;
        const percent = option.target ? Math.min(100, option.pieces / option.target * 100) : 100;
        return `<button class="puzzle-option${selected ? ' selected' : ''}${blocked ? ' blocked' : ''}" type="button" data-action="assign-slot" data-date="${date}" data-slot="${slot.index}" data-puzzle-id="${escapeHtml(option.id)}" aria-pressed="${selected}"${option.full ? ' disabled' : ''}>
          <span class="puzzle-option-name">${escapeHtml(option.name)}</span>
          <span class="puzzle-option-bar"><span class="progress-track"><span class="progress-fill green-fill" style="width:${percent}%"></span></span></span>
          <span class="puzzle-option-meta">${option.pieces}/${option.target} · ${option.full ? 'Complete' : `${option.remaining} left`}</span>
        </button>`;
      }).join('');
      const pendingOption = `<button class="puzzle-option pending-option${slot.applied ? '' : ' selected'}" type="button" data-action="unassign-slot" data-date="${date}" data-slot="${slot.index}" aria-pressed="${!slot.applied}">
          <span class="puzzle-option-name">Leave pending</span>
          <span class="puzzle-option-meta">Assign this piece later</span>
        </button>`;
      return `<li class="slot ${slot.applied ? 'assigned' : 'pending'}">
        <div class="slot-head"><span class="slot-label">Piece ${slot.index + 1}</span><span class="reward-tag ${slot.kind}">${slot.kind === 'normal' ? 'Normal reward' : 'Guaranteed reward'}</span><span class="slot-state">${escapeHtml(label)}</span></div>
        <div class="slot-options">${options}${pendingOption}</div>
      </li>`;
    }).join('');
    return `<div class="assign-group" data-date="${date}">
      <div class="assign-group-head"><div class="assign-group-title"><strong>${formatDate(view.date)}</strong>${rewards.join('')}</div><div class="assign-group-actions">${status}${actions}</div></div>
      <ol class="slot-list${view.slots.length > 6 ? ' scrollable' : ''}">${slots}</ol>
    </div>`;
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
    const pending = state.derived.pendingPieces;
    els.simPendingNote.classList.toggle('hidden', pending === 0);
    els.simPendingNote.textContent = `Pending unassigned pieces: ${formatNumber(pending)} → pieces still needed after pending: ${formatNumber(Math.max(0, projection.remainingPieces - pending))}`;
  }

  function renderScenarios() {
    const projection = getProjectionInputs();
    const n = projection.days * projection.lessonsPerDay;
    const model = calculateModel(n, projection.probability, projection.inventory, projection.remainingPieces, state.settings.duplicateThreshold, state.derived.pendingPieces);
    const rows = model.scenarios;
    els.scenarioSummary.innerHTML = `
      <div class="summary-item"><span>Most likely outcome</span><strong>${formatNumber(model.mostLikely)} duplicates</strong></div>
      <div class="summary-item"><span>Expected new pieces</span><strong>${formatDecimal(model.expectedNewPieces)}</strong></div>
      <div class="summary-item"><span>Expected pieces remaining</span><strong>${formatDecimal(model.expectedRemainingPieces)}</strong></div>`;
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
      const model = calculateModel(n, probability, projection.inventory, projection.remainingPieces, state.settings.duplicateThreshold, state.derived.pendingPieces);
      const percent = model.completionProbability * 100;
      return `<div class="comparison-row"><span class="prob-label">${Math.round(probability * 100)}%</span><div class="comparison-bar"><span style="width:${percent}%"></span></div><span class="chance">${formatPercentValue(percent)}</span></div>`;
    }).join('');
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
      remainingPieces: readInt(els.simRemainingPieces, state.derived.remainingPieces, 0, 100000000)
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
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'start-rename') startRename(button.dataset.id);
    else if (action === 'save-rename') saveRename(button.dataset.id);
    else if (action === 'cancel-rename') cancelRename();
    else if (action === 'delete-puzzle') deletePuzzle(button.dataset.id);
  }

  function handlePuzzleInput(event) {
    if (!event.target.classList.contains('puzzle-rename-input')) return;
    state.renameDraft = event.target.value;
  }

  function handlePuzzleKeydown(event) {
    if (!event.target.classList.contains('puzzle-rename-input')) return;
    if (event.key === 'Enter') { event.preventDefault(); saveRename(event.target.dataset.id); }
    else if (event.key === 'Escape') { event.preventDefault(); cancelRename(); }
  }

  function deletePuzzle(id) {
    if (state.basePuzzles.length <= 1) { window.alert('Keep at least one puzzle in the tracker.'); return; }
    const puzzle = state.basePuzzles.find((item) => item.id === id);
    if (!puzzle || !window.confirm(`Remove ${puzzle.name}? Its recorded progress will be removed.`)) return;
    state.basePuzzles = state.basePuzzles.filter((item) => item.id !== id);
    if (state.renamingId === id) { state.renamingId = null; state.renameDraft = ''; state.renameError = ''; }
    refresh();
  }

  function startRename(id) {
    const puzzle = state.basePuzzles.find((item) => item.id === id);
    if (!puzzle) return;
    state.renamingId = id; state.renameDraft = puzzle.name; state.renameError = '';
    render();
    focusRenameInput();
  }

  function saveRename(id) {
    const puzzle = state.basePuzzles.find((item) => item.id === id);
    if (!puzzle) return;
    const name = String(state.renameDraft || '').trim().slice(0, 60);
    if (!name) { state.renameError = 'Enter a name before saving.'; render(); focusRenameInput(); return; }
    puzzle.name = name;
    state.renamingId = null; state.renameDraft = ''; state.renameError = '';
    refresh();
  }

  function cancelRename() {
    state.renamingId = null; state.renameDraft = ''; state.renameError = '';
    render();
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
    if (editedRecord) Object.assign(editedRecord, record); else if (existing) Object.assign(existing, record); else state.dailyRecords.push({ ...record, assignments: [] });
    state.editingDate = null;
    state.assigningDate = date;
    els.reportDate.value = localDateString();
    els.reportLessons.value = '';
    els.reportDuplicates.value = '';
    els.dailySubmit.textContent = 'Save report';
    els.cancelEditBtn.classList.add('hidden');
    refresh();
    const saved = state.derived.recordViews.find((view) => view.date === date);
    const earned = saved ? saved.totalNew : 0;
    if (!earned) { state.assigningDate = null; render(); }
    setDailyHint(earned ? `Report saved. ${earned} new piece${earned === 1 ? '' : 's'} waiting for assignment below.` : 'Report saved. Dependent rewards and puzzle progress were recalculated.', false);
    if (earned) scrollToAssignment();
  }

  function handleHistoryClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'assign-record') { state.assigningDate = button.dataset.date; render(); scrollToAssignment(); return; }
    if (button.dataset.action !== 'edit-record') return;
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

  function resetUiState() {
    state.editingDate = null;
    state.assigningDate = null;
    state.renamingId = null;
    state.renameDraft = '';
    state.renameError = '';
  }

  function targetForPuzzle(puzzle) { return Math.max(state.settings.piecesPerPuzzle, puzzle.pieces); }
  function puzzleName(id) { const puzzle = state.derived.puzzles.find((item) => item.id === id); return puzzle ? puzzle.name : 'Removed puzzle'; }
  function scrollToAssignment() { if (els.assignmentPanel.scrollIntoView) els.assignmentPanel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function focusRenameInput() {
    const input = els.puzzleList.querySelector ? els.puzzleList.querySelector('.puzzle-rename-input') : null;
    if (!input) return;
    input.focus();
    if (input.select) input.select();
  }

  function handleAssignmentClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const date = button.dataset.date;
    if (action === 'assign-slot') setAssignment(date, toInt(button.dataset.slot, -1), button.dataset.puzzleId);
    else if (action === 'unassign-slot') setAssignment(date, toInt(button.dataset.slot, -1), null);
    else if (action === 'auto-assign') autoAssignRecord(date);
    else if (action === 'close-assign') { state.assigningDate = null; render(); }
  }

  function setAssignment(date, slotIndex, puzzleId) {
    const view = state.derived.recordViews.find((item) => item.date === date);
    const record = state.dailyRecords.find((item) => item.date === date);
    if (!view || !record || slotIndex < 0 || slotIndex >= view.slots.length) return;
    if (puzzleId != null) {
      const option = view.slots[slotIndex].options.find((item) => item.id === puzzleId);
      if (!option || option.full) return;
    }
    if (!Array.isArray(record.assignments)) record.assignments = [];
    while (record.assignments.length <= slotIndex) record.assignments.push(null);
    record.assignments[slotIndex] = puzzleId;
    refresh();
  }

  function autoAssignRecord(date) {
    const view = state.derived.recordViews.find((item) => item.date === date);
    const record = state.dailyRecords.find((item) => item.date === date);
    if (!view || !record) return;
    if (!Array.isArray(record.assignments)) record.assignments = [];
    const used = {};
    let changed = false;
    for (const slot of view.slots) {
      if (slot.applied) continue;
      const option = slot.options.find((item) => !item.full && item.remaining - (used[item.id] || 0) > 0);
      if (!option) continue;
      while (record.assignments.length <= slot.index) record.assignments.push(null);
      record.assignments[slot.index] = option.id;
      used[option.id] = (used[option.id] || 0) + 1;
      changed = true;
    }
    if (changed) refresh();
  }

  function exportJson() {
    const payload = {
      app: 'Puzzle Journey Tracker', version: 1, exportedAt: new Date().toISOString(),
      settings: state.settings, basePuzzles: state.basePuzzles, duplicateInventory: state.baseDuplicateInventory,
      dailyRecords: state.dailyRecords, projection: state.projection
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
        resetUiState();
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
    resetUiState();
    els.reportDate.value = localDateString();
    els.reportLessons.value = '';
    els.reportDuplicates.value = '';
    els.dailySubmit.textContent = 'Save report';
    els.cancelEditBtn.classList.add('hidden');
    refresh();
  }

  function recompute() {
    const result = replayRecords(state.basePuzzles, state.baseDuplicateInventory, state.dailyRecords, state.settings, false);
    state.dailyRecords = result.records;
    const puzzles = result.puzzles;
    const requiredPieces = puzzles.reduce((sum, puzzle) => sum + targetForPuzzle(puzzle), 0);
    const completedPieces = puzzles.reduce((sum, puzzle) => sum + Math.min(puzzle.pieces, targetForPuzzle(puzzle)), 0);
    const completedPuzzles = puzzles.filter((puzzle) => puzzle.pieces >= targetForPuzzle(puzzle)).length;
    const pendingPieces = result.views.reduce((sum, view) => sum + view.pendingNew, 0);
    return { puzzles, duplicateInventory: result.duplicateInventory, requiredPieces, completedPieces, remainingPieces: Math.max(0, requiredPieces - completedPieces), completedPuzzles, incompletePuzzles: puzzles.length - completedPuzzles, pendingPieces, recordViews: result.views };
  }

  // Replays daily records in date order. Each earned piece is one slot; a slot is applied
  // only when it has an assignment and that puzzle still has room, otherwise it stays pending.
  function replayRecords(basePuzzles, baseInventory, records, settings, migrateLegacy) {
    const puzzles = clone(basePuzzles);
    const targetFor = (puzzle) => Math.max(settings.piecesPerPuzzle, puzzle.pieces);
    let duplicateInventory = baseInventory;
    const recalculated = [];
    const views = [];
    for (const source of [...records].sort((a, b) => a.date.localeCompare(b.date))) {
      const lessons = Math.max(0, toInt(source.lessons, 0));
      const duplicates = Math.min(lessons, Math.max(0, toInt(source.duplicates, 0)));
      const normalNew = lessons - duplicates;
      duplicateInventory += duplicates;
      const guaranteedNew = Math.floor(duplicateInventory / settings.duplicateThreshold);
      duplicateInventory %= settings.duplicateThreshold;
      const totalNew = normalNew + guaranteedNew;
      const legacy = !Array.isArray(source.assignments);
      const assignments = legacy ? [] : source.assignments.map((value) => (value == null ? null : String(value)));
      const slots = [];
      let appliedNew = 0;
      for (let index = 0; index < totalNew; index++) {
        const options = puzzles.map((puzzle) => {
          const target = targetFor(puzzle);
          return { id: puzzle.id, name: puzzle.name, pieces: puzzle.pieces, target, remaining: Math.max(0, target - puzzle.pieces), full: puzzle.pieces >= target };
        });
        let requestedId = legacy ? null : assignments[index] ?? null;
        if (legacy && migrateLegacy) { const open = options.find((option) => !option.full); requestedId = open ? open.id : null; assignments[index] = requestedId; }
        const puzzle = requestedId ? puzzles.find((item) => item.id === requestedId) : null;
        const applied = Boolean(puzzle && puzzle.pieces < targetFor(puzzle));
        if (applied) { puzzle.pieces += 1; appliedNew += 1; }
        slots.push({ index, kind: index < normalNew ? 'normal' : 'guaranteed', puzzleId: requestedId, applied, blocked: applied || !requestedId ? null : (puzzle ? 'full' : 'missing'), after: applied ? { pieces: puzzle.pieces, target: targetFor(puzzle) } : null, options });
      }
      const record = { date: source.date, lessons, duplicates, normalNew, guaranteedNew, totalNew, appliedNew, pendingNew: totalNew - appliedNew, assignments };
      recalculated.push(record);
      views.push({ ...record, slots });
    }
    return { puzzles, duplicateInventory, records: recalculated, views };
  }

  function calculateModel(n, probability, inventory, remainingPieces, threshold, pendingPieces = 0) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    probability = Math.min(1, Math.max(0, Number(probability) || 0));
    inventory = Math.max(0, Math.floor(Number(inventory) || 0));
    remainingPieces = Math.max(0, Math.floor(Number(remainingPieces) || 0));
    threshold = Math.max(1, Math.floor(Number(threshold) || 1));
    // Pending pieces are already earned, so they reduce the need once and are never counted as future rewards.
    const need = Math.max(0, remainingPieces - Math.max(0, Math.floor(Number(pendingPieces) || 0)));
    const probabilities = binomialProbabilities(n, probability);
    const scenarios = probabilities.map((prob, duplicates) => {
      const normalNew = n - duplicates;
      const guaranteedNew = Math.floor((inventory + duplicates) / threshold);
      const totalNew = normalNew + guaranteedNew;
      const remaining = Math.max(0, need - totalNew);
      return { duplicates, probability: prob, normalNew, guaranteedNew, totalNew, remainingPieces: remaining, success: remaining === 0 };
    });
    const completionProbability = scenarios.reduce((sum, row) => sum + (row.success ? row.probability : 0), 0);
    const expectedNewPieces = scenarios.reduce((sum, row) => sum + row.probability * row.totalNew, 0);
    const expectedRemainingPieces = scenarios.reduce((sum, row) => sum + row.probability * row.remainingPieces, 0);
    let mostLikely = 0;
    for (const row of scenarios) if (row.probability > scenarios[mostLikely].probability) mostLikely = row.duplicates;
    return { scenarios, need, completionProbability: Math.min(1, Math.max(0, completionProbability)), expectedNewPieces, expectedRemainingPieces, mostLikely };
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

  function getProjectionInputs() {
    const d = state.derived || recompute();
    if (state.projection) return { ...state.projection };
    return { probability: state.settings.duplicateProbability, lessonsPerDay: state.settings.maxLessonsPerDay, days: state.settings.remainingDays, inventory: d.duplicateInventory, remainingPieces: d.remainingPieces };
  }

  function defaultState() {
    return { settings: { ...DEFAULT_SETTINGS }, basePuzzles: clone(DEFAULT_PUZZLES), baseDuplicateInventory: 3, dailyRecords: [], projection: null };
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
    const basePuzzles = sourcePuzzles.map((puzzle, index) => { const name = String(puzzle.name || '').trim().slice(0, 60); return { id: String(puzzle.id || `puzzle-${index + 1}`), name: name || `Puzzle ${index + 1}`, pieces: toInt(puzzle.pieces, 0, 0, 100000000) }; });
    if (!basePuzzles.length) basePuzzles.push({ id: 'puzzle-a', name: 'Puzzle A', pieces: 0 });
    const knownIds = new Set(basePuzzles.map((puzzle) => puzzle.id));
    const sourceRecords = Array.isArray(raw && raw.dailyRecords) ? raw.dailyRecords.filter((record) => record && /^\d{4}-\d{2}-\d{2}$/.test(record.date)) : [];
    const dailyRecords = [...new Map(sourceRecords.map((record) => [record.date, record])).values()].map((record) => ({
      date: record.date, lessons: toInt(record.lessons, 0, 0, 1000000), duplicates: toInt(record.duplicates, 0, 0, 1000000),
      normalNew: 0, guaranteedNew: 0, totalNew: 0, appliedNew: 0, pendingNew: 0,
      // Records saved before manual assignment have no `assignments`; replayRecords fills them in
      // with the old top-to-bottom behaviour so existing progress is preserved.
      assignments: Array.isArray(record.assignments) ? record.assignments.map((value) => (value != null && knownIds.has(String(value)) ? String(value) : null)) : null
    }));
    const baseDuplicateInventory = toInt(raw && raw.baseDuplicateInventory, 3, 0, 100000000);
    const migrated = replayRecords(basePuzzles, baseDuplicateInventory, dailyRecords, settings, true);
    const projection = raw && raw.projection ? {
      probability: toFloat(raw.projection.probability, settings.duplicateProbability, 0, 1),
      lessonsPerDay: toInt(raw.projection.lessonsPerDay, settings.maxLessonsPerDay, 0, 1000), days: toInt(raw.projection.days, settings.remainingDays, 0, 3650),
      inventory: toInt(raw.projection.inventory, 0, 0, 100000000), remainingPieces: toInt(raw.projection.remainingPieces, 0, 0, 100000000)
    } : null;
    return { settings, basePuzzles, baseDuplicateInventory, dailyRecords: migrated.records, projection, derived: null };
  }

  function persist() {
    try {
      const serializable = { settings: state.settings, basePuzzles: state.basePuzzles, baseDuplicateInventory: state.baseDuplicateInventory, dailyRecords: state.dailyRecords, projection: state.projection };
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
