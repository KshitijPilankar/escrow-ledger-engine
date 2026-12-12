document.addEventListener('DOMContentLoaded', () => {
    const api = window.EscrowApi;
    const role = api.userRole;

    async function loadWallet() {
        if (role !== 'CLIENT' && role !== 'FREELANCER') return;
        const balanceEl = document.getElementById('wallet-balance-card');
        const entriesEl = document.getElementById('wallet-entries-container');
        try {
            const [wallet, entries] = await Promise.all([
                api.request('/api/wallet'),
                api.request('/api/wallet/entries')
            ]);
            if (balanceEl) {
                balanceEl.textContent = api.formatInr(wallet.balancePaise);
            }
            api.refreshNavWallet();

            if (!entriesEl) return;
            if (!entries || entries.length === 0) {
                entriesEl.innerHTML = '<p class="text-slate-500 text-xs">No wallet transactions yet.</p>';
                return;
            }
            const rowsHtml = entries.slice(0, 8).map(e => `
                <tr class="border-t border-slate-800/80">
                    <td class="py-2 pr-3 text-slate-400 whitespace-nowrap">${api.escapeHtml(api.formatDate(e.createdAt))}</td>
                    <td class="py-2 pr-3 font-medium text-slate-200">${api.escapeHtml(e.type)}</td>
                    <td class="py-2 pr-3 text-slate-300">M#${api.escapeHtml(e.milestoneId)}</td>
                    <td class="py-2 text-right font-mono font-semibold ${e.amountPaise >= 0 ? 'text-emerald-400' : 'text-rose-400'}">
                        ${e.amountPaise >= 0 ? '+' : ''}${api.escapeHtml(api.formatInr(e.amountPaise))}
                    </td>
                </tr>
            `).join('');
            entriesEl.innerHTML = `
                <table class="w-full text-left">
                    <thead class="text-[11px] uppercase text-slate-400">
                        <tr>
                            <th class="pb-2 pr-3">Time</th>
                            <th class="pb-2 pr-3">Type</th>
                            <th class="pb-2 pr-3">Milestone</th>
                            <th class="pb-2 text-right">Amount</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            `;
        } catch (err) {
            if (entriesEl) {
                entriesEl.innerHTML = `<p class="text-rose-400 text-xs">${api.escapeHtml(err.message)}</p>`;
            }
        }
    }

    function renderMilestoneActions(contract, m) {
        const buttons = [];
        const downloadUrl = m.latestDeliverableId
            ? `${api.contextPath}/api/deliverables/${m.latestDeliverableId}/download`
            : null;

        if (role === 'CLIENT') {
            if (m.status === 'PENDING_FUNDING') {
                if (contract.status === 'ACTIVE') {
                    buttons.push(`<button type="button" data-action="fund" data-id="${m.id}"
                        class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
                        Fund Escrow
                    </button>`);
                } else {
                    buttons.push(`<span class="text-[11px] text-amber-300">Waiting for freelancer to accept contract</span>`);
                }
                buttons.push(`<button type="button" data-action="cancel" data-id="${m.id}"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium cursor-pointer">
                    Cancel
                </button>`);
            } else if (m.status === 'FUNDED') {
                buttons.push(`<button type="button" data-action="reclaim" data-id="${m.id}"
                    class="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer">
                    Reclaim Overdue
                </button>`);
                buttons.push(`<button type="button" data-action="dispute" data-id="${m.id}"
                    class="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer">
                    Open Dispute
                </button>`);
            } else if (m.status === 'SUBMITTED') {
                if (downloadUrl) {
                    buttons.push(`<a href="${downloadUrl}"
                        class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-medium">
                        Download Deliverable
                    </a>`);
                }
                buttons.push(`<button type="button" data-action="approve" data-id="${m.id}"
                    class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
                    Approve &amp; Release
                </button>`);
                if (m.revisionCount < 2) {
                    buttons.push(`<button type="button" data-action="request-changes" data-id="${m.id}"
                        class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer">
                        Request Changes (${2 - m.revisionCount} left)
                    </button>`);
                }
                buttons.push(`<button type="button" data-action="dispute" data-id="${m.id}"
                    class="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer">
                    Open Dispute
                </button>`);
            } else if (downloadUrl) {
                buttons.push(`<a href="${downloadUrl}"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-medium">
                    Download Deliverable
                </a>`);
            }
        } else if (role === 'FREELANCER') {
            if (m.status === 'FUNDED') {
                buttons.push(`
                    <form class="upload-deliverable-form flex flex-wrap items-center gap-2" data-id="${m.id}">
                        <input type="file" name="file" required
                               class="text-xs text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700">
                        <button type="submit"
                                class="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold cursor-pointer">
                            Upload Deliverable
                        </button>
                    </form>
                `);
                buttons.push(`<button type="button" data-action="dispute" data-id="${m.id}"
                    class="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer">
                    Open Dispute
                </button>`);
            } else if (m.status === 'SUBMITTED') {
                if (downloadUrl) {
                    buttons.push(`<a href="${downloadUrl}"
                        class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-medium">
                        Download Deliverable
                    </a>`);
                }
                buttons.push(`<button type="button" data-action="dispute" data-id="${m.id}"
                    class="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer">
                    Open Dispute
                </button>`);
            } else if (downloadUrl) {
                buttons.push(`<a href="${downloadUrl}"
                    class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-medium">
                    Download Deliverable
                </a>`);
            }
        } else if (role === 'ADMIN' && downloadUrl) {
            buttons.push(`<a href="${downloadUrl}"
                class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-medium">
                Download Deliverable
            </a>`);
        }

        return buttons.join('');
    }

    function renderContracts(details) {
        const container = document.getElementById('contracts-container');
        if (!container) return;

        if (!details || details.length === 0) {
            container.innerHTML = `<div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-sm text-slate-400">
                No contracts found yet.
            </div>`;
            return;
        }

        container.innerHTML = details.map(c => {
            const acceptBtn = (role === 'FREELANCER' && c.status === 'DRAFT')
                ? `<button type="button" data-accept-contract="${c.id}"
                       class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
                       Accept Contract
                   </button>`
                : '';

            const addMilestoneForm = (role === 'CLIENT' && (c.status === 'DRAFT' || c.status === 'ACTIVE'))
                ? `<form class="add-milestone-form mt-4 pt-4 border-t border-slate-800 grid grid-cols-1 md:grid-cols-5 gap-3 items-end" data-contract-id="${c.id}">
                       <div>
                           <label class="block text-[11px] text-slate-400 mb-1">Milestone Title</label>
                           <input name="title" type="text" required maxlength="160" placeholder="Wireframes"
                                  class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-100">
                       </div>
                       <div>
                           <label class="block text-[11px] text-slate-400 mb-1">Description</label>
                           <input name="description" type="text" placeholder="Deliverable scope"
                                  class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-100">
                       </div>
                       <div>
                           <label class="block text-[11px] text-slate-400 mb-1">Amount (INR ₹)</label>
                           <input name="amountInr" type="number" step="0.01" min="1" required placeholder="5000"
                                  class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-100">
                       </div>
                       <div>
                           <label class="block text-[11px] text-slate-400 mb-1">Due Date (UTC)</label>
                           <input name="dueAt" type="datetime-local" required
                                  class="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-100">
                       </div>
                       <button type="submit"
                               class="py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer">
                           + Add Milestone
                       </button>
                   </form>`
                : '';

            const milestonesHtml = (c.milestones && c.milestones.length > 0)
                ? c.milestones.map(m => `
                    <div class="rounded-xl bg-slate-950/70 border border-slate-800 p-4 space-y-3">
                        <div class="flex flex-wrap items-start justify-between gap-3">
                            <div class="space-y-1">
                                <div class="flex flex-wrap items-center gap-2">
                                    <span class="text-xs font-mono text-slate-400">#${m.seq} (ID ${m.id})</span>
                                    <span class="font-semibold text-sm text-slate-100">${api.escapeHtml(m.title)}</span>
                                    ${api.statusBadge(m.status)}
                                </div>
                                ${m.description ? `<p class="text-xs text-slate-400">${api.escapeHtml(m.description)}</p>` : ''}
                                <div class="flex flex-wrap gap-4 text-[11px] text-slate-400 pt-1">
                                    <span>Due: <span class="text-slate-300">${api.escapeHtml(api.formatDate(m.dueAt))}</span></span>
                                    ${m.reviewDeadline ? `<span>Review Deadline: <span class="text-violet-300">${api.escapeHtml(api.formatDate(m.reviewDeadline))}</span></span>` : ''}
                                    <span>Revisions: <span class="text-slate-300">${m.revisionCount}/2</span></span>
                                </div>
                            </div>
                            <div class="text-right">
                                <div class="text-base font-bold font-mono text-emerald-400">${api.escapeHtml(api.formatInr(m.amountPaise))}</div>
                            </div>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            ${renderMilestoneActions(c, m)}
                        </div>
                    </div>
                `).join('')
                : '<p class="text-xs text-slate-500">No milestones added yet.</p>';

            return `
                <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div class="space-y-1">
                            <div class="flex flex-wrap items-center gap-2.5">
                                <h3 class="text-base font-semibold text-slate-100">${api.escapeHtml(c.title)}</h3>
                                ${api.statusBadge(c.status)}
                            </div>
                            <div class="text-xs text-slate-400">
                                Contract #${c.id} &bull; Client: <span class="text-slate-200">${api.escapeHtml(c.clientName)}</span>
                                &bull; Freelancer: <span class="text-slate-200">${api.escapeHtml(c.freelancerName)}</span>
                                &bull; Review Window: <span class="text-slate-200">${c.reviewWindowHours}h</span>
                            </div>
                        </div>
                        <div>${acceptBtn}</div>
                    </div>
                    <div class="space-y-3">${milestonesHtml}</div>
                    ${addMilestoneForm}
                </div>
            `;
        }).join('');
    }

    function renderAdminFastForward(details) {
        const container = document.getElementById('admin-fastforward-container');
        if (!container) return;

        const candidates = [];
        details.forEach(c => {
            (c.milestones || []).forEach(m => {
                if (m.status === 'SUBMITTED' || m.status === 'FUNDED') {
                    candidates.push({ contractTitle: c.title, milestone: m });
                }
            });
        });

        if (candidates.length === 0) {
            container.innerHTML = '<p class="text-xs text-slate-400">No SUBMITTED or FUNDED milestones available to fast-forward.</p>';
            return;
        }

        container.innerHTML = candidates.map(({ contractTitle, milestone }) => {
            const isSubmitted = milestone.status === 'SUBMITTED';
            const targetDeadline = isSubmitted ? 'REVIEW' : 'DUE';
            const btnLabel = isSubmitted
                ? 'Expire Review &amp; Auto-Release'
                : 'Expire Due Date (+48h Grace)';
            const btnClass = isSubmitted
                ? 'bg-violet-600 hover:bg-violet-500'
                : 'bg-amber-600 hover:bg-amber-500';

            return `
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950 border border-slate-800 px-4 py-3">
                    <div class="space-y-0.5">
                        <div class="flex items-center gap-2 text-sm">
                            <span class="font-mono text-xs text-slate-400">M#${milestone.id}</span>
                            <span class="font-semibold text-slate-100">${api.escapeHtml(milestone.title)}</span>
                            ${api.statusBadge(milestone.status)}
                        </div>
                        <div class="text-xs text-slate-400">
                            Contract: ${api.escapeHtml(contractTitle)} &bull; ${api.escapeHtml(api.formatInr(milestone.amountPaise))}
                        </div>
                    </div>
                    <button type="button"
                            data-fastforward-id="${milestone.id}"
                            data-fastforward-deadline="${targetDeadline}"
                            class="px-3.5 py-1.5 rounded-xl ${btnClass} text-white text-xs font-semibold cursor-pointer">
                        ${btnLabel}
                    </button>
                </div>
            `;
        }).join('');
    }

    async function loadContracts() {
        if (role === 'ARBITRATOR') return;
        const container = document.getElementById('contracts-container');
        try {
            const summaries = await api.request('/api/contracts');
            const details = await Promise.all(
                summaries.map(s => api.request(`/api/contracts/${s.id}`))
            );
            renderContracts(details);
            if (role === 'ADMIN' && api.isDevProfile) {
                renderAdminFastForward(details);
            }
        } catch (err) {
            if (container) {
                container.innerHTML = `<p class="text-rose-400 text-sm">${api.escapeHtml(err.message)}</p>`;
            }
        }
    }

    async function loadArbitratorDisputes() {
        if (role !== 'ARBITRATOR') return;
        const container = document.getElementById('arbitrator-disputes-container');
        if (!container) return;
        try {
            const disputes = await api.request('/api/disputes');
            if (!disputes || disputes.length === 0) {
                container.innerHTML = '<p class="text-sm text-slate-400">No open disputes in queue.</p>';
                return;
            }
            container.innerHTML = disputes.map(d => {
                const downloadHtml = d.latestDeliverableId
                    ? `<a href="${api.contextPath}/api/deliverables/${d.latestDeliverableId}/download"
                          class="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-medium">
                          Download Evidence (${api.escapeHtml(d.latestDeliverableName || 'deliverable')})
                       </a>`
                    : '<span class="text-xs text-slate-500">No deliverable uploaded</span>';

                return `
                    <div class="rounded-2xl bg-slate-950 border border-slate-800 p-5 space-y-4">
                        <div class="flex flex-wrap items-start justify-between gap-3">
                            <div class="space-y-1">
                                <div class="flex flex-wrap items-center gap-2">
                                    <span class="text-xs font-mono text-slate-400">Dispute #${d.id}</span>
                                    <span class="font-semibold text-slate-100">${api.escapeHtml(d.contractTitle)} — ${api.escapeHtml(d.milestoneTitle)}</span>
                                    ${api.statusBadge(d.milestoneStatus)}
                                </div>
                                <div class="text-xs text-slate-400">
                                    Client: <span class="text-slate-200">${api.escapeHtml(d.clientName)}</span>
                                    &bull; Freelancer: <span class="text-slate-200">${api.escapeHtml(d.freelancerName)}</span>
                                    &bull; Opened by: <span class="text-rose-300">${api.escapeHtml(d.openedByName)}</span>
                                    &bull; ${api.escapeHtml(api.formatDate(d.openedAt))}
                                </div>
                            </div>
                            <div class="text-base font-bold font-mono text-emerald-400">${api.escapeHtml(api.formatInr(d.amountPaise))}</div>
                        </div>

                        <div class="rounded-xl bg-slate-900 border border-slate-800 p-3 text-xs text-slate-300">
                            <span class="font-semibold text-slate-400">Reason:</span> ${api.escapeHtml(d.reason)}
                        </div>

                        <div class="flex flex-wrap items-center justify-between gap-3">
                            <div>${downloadHtml}</div>
                            <div class="flex flex-wrap items-center gap-2">
                                <input type="text" placeholder="Arbitrator decision notes"
                                       data-dispute-notes="${d.id}"
                                       class="w-64 rounded-xl bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500">
                                <button type="button" data-resolve-dispute="${d.id}" data-resolution="RELEASE"
                                        class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer">
                                    Resolve: RELEASE
                                </button>
                                <button type="button" data-resolve-dispute="${d.id}" data-resolution="REFUND"
                                        class="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer">
                                    Resolve: REFUND
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        } catch (err) {
            container.innerHTML = `<p class="text-rose-400 text-sm">${api.escapeHtml(err.message)}</p>`;
        }
    }

    async function refreshAll() {
        await Promise.all([loadWallet(), loadContracts(), loadArbitratorDisputes()]);
    }

    const createContractForm = document.getElementById('create-contract-form');
    if (createContractForm) {
        createContractForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const freelancerEmail = document.getElementById('contract-freelancer-email').value.trim();
            const title = document.getElementById('contract-title').value.trim();
            const reviewWindowHours = Number(document.getElementById('contract-review-hours').value || 72);
            try {
                await api.request('/api/contracts', {
                    method: 'POST',
                    idempotent: false,
                    body: { freelancerEmail, title, reviewWindowHours }
                });
                api.toast('Contract created in DRAFT status', 'success');
                createContractForm.reset();
                document.getElementById('contract-review-hours').value = 72;
                await refreshAll();
            } catch (err) {
                api.toast(err.message || 'Failed to create contract', 'error');
            }
        });
    }

    document.addEventListener('submit', async (e) => {
        const addForm = e.target.closest('.add-milestone-form');
        if (addForm) {
            e.preventDefault();
            const contractId = addForm.dataset.contractId;
            const title = addForm.querySelector('[name="title"]').value.trim();
            const description = addForm.querySelector('[name="description"]').value.trim();
            const amountInr = Number(addForm.querySelector('[name="amountInr"]').value);
            const dueLocal = addForm.querySelector('[name="dueAt"]').value;
            const amountPaise = Math.round(amountInr * 100);
            const dueAt = new Date(dueLocal).toISOString();

            try {
                await api.request(`/api/contracts/${contractId}/milestones`, {
                    method: 'POST',
                    idempotent: false,
                    body: { title, description, amountPaise, dueAt }
                });
                api.toast('Milestone added', 'success');
                await refreshAll();
            } catch (err) {
                api.toast(err.message || 'Failed to add milestone', 'error');
            }
            return;
        }

        const uploadForm = e.target.closest('.upload-deliverable-form');
        if (uploadForm) {
            e.preventDefault();
            const milestoneId = uploadForm.dataset.id;
            const fileInput = uploadForm.querySelector('input[type="file"]');
            if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
                api.toast('Please select a file to upload', 'error');
                return;
            }
            const fd = new FormData();
            fd.append('file', fileInput.files[0]);
            try {
                await api.request(`/api/milestones/${milestoneId}/deliverables`, {
                    method: 'POST',
                    body: fd
                });
                api.toast('Deliverable uploaded & milestone submitted', 'success');
                await refreshAll();
            } catch (err) {
                api.toast(err.message || 'Upload failed', 'error');
            }
        }
    });

    document.addEventListener('click', async (e) => {
        const acceptBtn = e.target.closest('[data-accept-contract]');
        if (acceptBtn) {
            const contractId = acceptBtn.dataset.acceptContract;
            try {
                await api.request(`/api/contracts/${contractId}/accept`, { method: 'POST', idempotent: false });
                api.toast('Contract accepted (ACTIVE)', 'success');
                await refreshAll();
            } catch (err) {
                api.toast(err.message || 'Accept failed', 'error');
            }
            return;
        }

        const actionBtn = e.target.closest('[data-action]');
        if (actionBtn) {
            const action = actionBtn.dataset.action;
            const milestoneId = actionBtn.dataset.id;
            try {
                if (action === 'dispute') {
                    const reason = window.prompt('Enter dispute reason:');
                    if (!reason || !reason.trim()) return;
                    await api.request(`/api/milestones/${milestoneId}/disputes`, {
                        method: 'POST',
                        body: { reason: reason.trim() }
                    });
                    api.toast('Dispute opened', 'success');
                } else {
                    await api.request(`/api/milestones/${milestoneId}/${action}`, {
                        method: 'POST',
                        body: {}
                    });
                    api.toast(`Milestone ${action.replace('-', ' ')} succeeded`, 'success');
                }
                await refreshAll();
            } catch (err) {
                api.toast(err.message || `Action failed`, 'error');
            }
            return;
        }

        const resolveBtn = e.target.closest('[data-resolve-dispute]');
        if (resolveBtn) {
            const disputeId = resolveBtn.dataset.resolveDispute;
            const resolution = resolveBtn.dataset.resolution;
            const notesInput = document.querySelector(`[data-dispute-notes="${disputeId}"]`);
            const notes = notesInput ? notesInput.value.trim() : '';
            try {
                await api.request(`/api/disputes/${disputeId}/resolve`, {
                    method: 'POST',
                    body: { resolution, notes }
                });
                api.toast(`Dispute resolved with ${resolution}`, 'success');
                await refreshAll();
            } catch (err) {
                api.toast(err.message || 'Failed to resolve dispute', 'error');
            }
            return;
        }

        const ffBtn = e.target.closest('[data-fastforward-id]');
        if (ffBtn) {
            const milestoneId = ffBtn.dataset.fastforwardId;
            const deadline = ffBtn.dataset.fastforwardDeadline;
            try {
                await api.request(`/api/dev/milestones/${milestoneId}/expire`, {
                    method: 'POST',
                    idempotent: false,
                    body: { deadline }
                });
                api.toast(`Fast-forwarded milestone #${milestoneId} (${deadline})`, 'success');
                await refreshAll();
            } catch (err) {
                api.toast(err.message || 'Fast-forward failed', 'error');
            }
        }
    });

    const refreshBtn = document.getElementById('refresh-dashboard-btn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', refreshAll);
    }

    refreshAll();
});
