// Painel do Professor: alunos e membros da igreja com o progresso nas aulas
// do Avançai; detalhe do aluno com "Tornar membro" e a equipe do Avançai
// (espelha lesson_teacher_page.dart e student_detail_dialog.dart).
import { mountPanel } from './shared/painel.js'
import { lessonApi } from './lesson/lesson.api.js'
import {
    userApi, isTeacher, isSuperAdmin, canManageAvancaiTeam, isAvancaiTeam, canEditLessons, canDeleteUsers,
    whatsAppUrl, STATUSES, INVITATIONS, NO_FACILITATOR, CHURCH,
} from './user/user.api.js'
import { openLessonAdmin } from './lesson/lesson.admin.js'
import { LESSON_MODULES, isDispensed, moduleLabel, groupByModule, refId } from './lesson/lesson.utils.js'
import { giftTestApi, resultOf, bestGifts } from './gift/gift.api.js'
import {
    escapeHtml, toast, skeletons, emptyState, progressBar, fillProgress, openSheet,
    formatDate, initials, toDateInput, fromDateInput,
} from './shared/ui.js'

mountPanel({
    title: 'Painel do Professor',
    canAccess: isTeacher,
    deniedMessage: 'O Painel do Professor é só para a liderança do Avançai. Peça acesso ao pastor da sua igreja.',
    render: renderProfessor,
})

function renderProfessor(main, me) {
    let users = []
    let lessons = []
    let progresses = []
    let tests = [] // Testes dos Dons (contam no total, junto com as aulas)
    let tab = 'alunos' // 'alunos' | 'membros'
    let search = ''
    let filter = 'todos' // 'todos' | 'concluiram' | 'andamento' | 'nao-comecou' | 'batizados' | 'nao-batizados'

    main.innerHTML = `
        <div class="card report" id="relatorio" aria-label="Totais"></div>
        ${canEditLessons(me) ? '<button type="button" class="btn btn-outline" id="aulas" disabled>📚 Editar aulas</button>' : ''}
        <div class="filters">
            <div class="tabs" role="tablist" aria-label="Filtrar pessoas">
                <button type="button" class="tab" role="tab" data-tab="alunos" aria-selected="true">🎓 Alunos</button>
                <button type="button" class="tab" role="tab" data-tab="membros" aria-selected="false">🛡️ Membros</button>
            </div>
            <div class="stats" id="filtros" role="group" aria-label="Filtrar por progresso"></div>
            <div class="search-wrap">
                <label class="sr-only" for="busca">Buscar por nome, e-mail ou telefone</label>
                <input class="input" id="busca" type="search" placeholder="Buscar por nome, e-mail ou telefone" autocomplete="off">
            </div>
        </div>
        <div class="people" id="lista">${skeletons(4)}</div>`

    const relatorio = main.querySelector('#relatorio')
    const filtros = main.querySelector('#filtros')
    const lista = main.querySelector('#lista')

    const lessonsDone = (userId) => progresses.filter((p) => refId(p.userId) === userId)

    // Trilha de cada aluno: todas as aulas (RESET de batizado conta como feito) + testes
    // No painel do professor, batizado não tem RESET: ele nem entra na conta
    const skipsReset = (user, lesson) => isDispensed(user, lesson)

    // Membro já concluiu o Avançai (muitos fizeram no papel): conta tudo como
    // feito, mesmo sem notas no sistema
    function journey(user) {
        const visible = lessons.filter((l) => !skipsReset(user, l))
        const ids = new Set(visible.map((l) => l._id))
        const doneLessons = lessonsDone(user._id).filter((p) => ids.has(refId(p.lessonId))).length
        const doneTests = tests.filter((t) => resultOf(user, t.key)).length
        const total = visible.length + tests.length
        return { done: user.member ? total : doneLessons + doneTests, total }
    }

    // Uma fatia por aula (e por teste), na ordem da trilha, com a cor do módulo
    function segments(user) {
        const doneIds = new Set(lessonsDone(user._id).map((p) => refId(p.lessonId)))
        const groups = groupByModule(lessons.filter((l) => !skipsReset(user, l)))
        const parts = LESSON_MODULES.filter((m) => groups[m]?.length).map((m) => ({
            key: m,
            label: moduleLabel(m),
            items: groups[m].map((l) => user.member || doneIds.has(l._id)),
        }))
        if (tests.length) parts.push({ key: 'dons', label: 'TESTES DE DONS', items: tests.map((t) => user.member || Boolean(resultOf(user, t.key))) })
        return parts
    }

    function trailBar(user, trilha) {
        const parts = segments(user)
        const pct = trilha.total ? Math.round((trilha.done / trilha.total) * 100) : 0
        return `
            <div class="trail" role="img" aria-label="Progresso: ${trilha.done} de ${trilha.total} (aulas e testes dos dons)">
                <div class="progress-head"><strong>Progresso • ${pct}%</strong><span>${trilha.done} de ${trilha.total}</span></div>
                <div class="trail-bar">
                    ${parts.map((part) => part.items.map((done) =>
                        `<i class="seg seg-${part.key}${done ? ' on' : ''}"></i>`).join('')).join('')}
                </div>
                <div class="trail-legend">
                    ${parts.map((part) => `<span class="seg-${part.key}"><b></b>${escapeHtml(shortLabel(part.key, part.label))} ${part.items.filter(Boolean).length}/${part.items.length}</span>`).join('')}
                </div>
            </div>`
    }

    const finishedAll = (user) => {
        const t = journey(user)
        return t.total > 0 && t.done >= t.total
    }

    main.querySelectorAll('[data-tab]').forEach((button) => {
        button.addEventListener('click', () => {
            tab = button.dataset.tab
            // Trocar de aba mostra todo mundo dela: o filtro de progresso não fica escondendo gente
            filter = 'todos'
            main.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === button)))
            drawNumbers()
            drawList()
        })
    })

    filtros.addEventListener('click', (event) => {
        const button = event.target.closest('[data-filtro]')
        if (!button) return
        filter = button.dataset.filtro
        drawNumbers()
        drawList()
    })

    main.querySelector('#busca').addEventListener('input', (event) => {
        search = event.target.value.trim().toLowerCase()
        drawList()
    })

    const aulas = main.querySelector('#aulas')
    aulas?.addEventListener('click', () => openLessonAdmin(() => lessons, (next) => {
        lessons = next
        drawAll()
    }))

    async function load() {
        try {
            let catalog
            ;[users, lessons, progresses, catalog] = await Promise.all([
                // o super_admin veria todas as igrejas; os demais já veem só a própria
                userApi.getAll(isSuperAdmin(me) ? CHURCH.id : undefined),
                lessonApi.getAll(),
                lessonApi.getAllProgress(),
                giftTestApi.getCatalog(),
            ])
            tests = catalog.tests ?? []
            if (aulas) aulas.disabled = false
            drawAll()
        } catch (error) {
            showError(error)
        }
    }

    function showError(error) {
        relatorio.innerHTML = ''
        filtros.innerHTML = ''
        lista.innerHTML = emptyState({
            icon: '⚠️',
            message: error.message,
            action: '<button class="btn btn-primary" id="tentar">Tentar de novo</button>',
        })
        lista.querySelector('#tentar').addEventListener('click', () => {
            lista.innerHTML = skeletons(4)
            load()
        })
    }

    // Em cima, o relatório (só leitura); embaixo, os botões que filtram a aba aberta
    function drawNumbers() {
        const members = users.filter((u) => u.member).length
        const baptized = users.filter((u) => u.baptized).length
        const group = users.filter((u) => (tab === 'membros' ? u.member : !u.member))
        const finished = group.filter(finishedAll).length
        const notStarted = group.filter((u) => journey(u).done === 0).length
        const total = (value, label) => `<div><strong>${value}</strong><span>${label}</span></div>`
        relatorio.innerHTML = `
            ${total(users.length - members, 'Total de alunos')}
            ${total(members, 'Total de membros')}
            ${total(lessons.length + tests.length, 'Total de aulas')}
            ${total(baptized, 'Batizados')}
            ${total(users.length - baptized, 'Não batizados')}`
        const button = (key, value, label) => `
            <button type="button" class="stat-btn" data-filtro="${key}" aria-pressed="${filter === key}">
                <span>${label}</span><strong>${value}</strong>
            </button>`
        // Membro já concluiu: na aba Membros não há filtro de progresso
        filtros.innerHTML = `
            ${button('todos', group.length, 'Todos')}
            ${tab === 'membros' ? '' : `
                ${button('concluiram', finished, 'Concluíram tudo')}
                ${button('andamento', group.length - finished - notStarted, 'Em andamento')}
                ${button('nao-comecou', notStarted, 'Não começaram')}`}
            ${button('batizados', group.filter((u) => u.baptized).length, 'Batizados')}
            ${button('nao-batizados', group.filter((u) => !u.baptized).length, 'Não batizados')}`
    }

    function drawAll() {
        drawNumbers()
        drawList()
    }

    function clearFilters() {
        main.querySelector('#busca').value = ''
        search = ''
        filter = 'todos'
        drawNumbers()
        drawList()
    }

    function drawList() {
        const filtered = users
            .filter((u) => (tab === 'membros' ? u.member : !u.member))
            .filter((u) => {
                if (filter === 'todos') return true
                if (filter === 'batizados') return Boolean(u.baptized)
                if (filter === 'nao-batizados') return !u.baptized
                const { done } = journey(u)
                if (filter === 'concluiram') return finishedAll(u)
                return filter === 'andamento' ? done > 0 && !finishedAll(u) : done === 0
            })
            .filter((u) => !search || [u.name, u.email, u.phone].some((v) => String(v ?? '').toLowerCase().includes(search)))
            .sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? ''), 'pt-BR'))

        if (!filtered.length) {
            lista.innerHTML = emptyState({
                icon: search || filter !== 'todos' ? '🔍' : tab === 'membros' ? '🛡️' : '🎓',
                message: search || filter !== 'todos'
                    ? 'Ninguém encontrado com esses filtros.'
                    : tab === 'membros' ? 'Nenhum membro encontrado.' : 'Nenhum aluno encontrado.',
                action: search || filter !== 'todos' ? '<button class="btn btn-outline" id="limpar">Limpar filtros</button>' : '',
            })
            lista.querySelector('#limpar')?.addEventListener('click', clearFilters)
            return
        }

        lista.innerHTML = filtered.map((user, i) => {
            const done = lessonsDone(user._id).length + tests.filter((t) => resultOf(user, t.key)).length
            const trilha = journey(user)
            // div (e não button): o telefone dentro do card é um link
            return `
                <div class="card person" role="button" tabindex="0" data-user="${user._id}"
                    aria-label="Ver detalhes de ${escapeHtml(user.name || 'Sem nome')}" style="animation-delay:${Math.min(i, 8) * 50}ms">
                    <span class="avatar" aria-hidden="true">${escapeHtml(initials(user.name))}</span>
                    <span class="person-info">
                        <span>
                            <strong>${escapeHtml(user.name || 'Sem nome')}</strong>
                            <button type="button" class="copy-btn" data-copy="${escapeHtml(user.name || '')}" aria-label="Copiar nome de ${escapeHtml(user.name || 'Sem nome')}" title="Copiar nome">📋</button>
                            <span class="email" style="display:block">${escapeHtml(user.email ?? '')}</span>
                        </span>
                        <span class="tags">
                            ${user.member ? '<span class="tag tag-success">🛡️ Membro</span>' : ''}
                            ${isAvancaiTeam(user) ? '<span class="tag tag-accent">👥 Equipe Avançai</span>' : ''}
                            ${user.status ? `<span class="tag ${user.status === 'Presente' ? 'tag-success' : 'tag-danger'}">${escapeHtml(user.status)}</span>` : ''}
                            ${user.facilitator ? `<span class="tag">🤝 Facilitador: ${escapeHtml(user.facilitator)}</span>` : ''}
                            <span class="tag">💧 ${user.baptized ? 'Batizado' : 'Não batizado'}</span>
                            <span class="tag tag-accent">${user.member ? '✅ Avançai concluído' : `📖 ${done} ${done === 1 ? 'aula' : 'aulas'}`}</span>
                            ${user.phone ? phoneLink(user.phone) : ''}
                        </span>
                        ${trilha.total ? trailBar(user, trilha) : ''}
                    </span>
                </div>`
        }).join('')

        lista.querySelectorAll('[data-user]').forEach((card) => {
            // clique no telefone abre só o WhatsApp
            card.addEventListener('click', (event) => {
                const copy = event.target.closest('.copy-btn')
                if (copy) return copyName(copy)
                if (!event.target.closest('a')) openStudent(card.dataset.user)
            })
            card.addEventListener('keydown', (event) => {
                if (event.target !== card || (event.key !== 'Enter' && event.key !== ' ')) return
                event.preventDefault()
                openStudent(card.dataset.user)
            })
        })
        fillProgress(lista)
    }

    // Dados do aluno + situação de membro + progresso por módulo
    function openStudent(userId) {
        const dialog = openSheet(`
            <div class="sheet-head">
                <div><h2></h2><p></p></div>
                <button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button>
            </div>
            <div class="sheet-body"></div>
            <div class="sheet-foot"><button type="button" class="btn btn-outline" data-close>Fechar</button></div>`)
        dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()))

        const body = dialog.querySelector('.sheet-body')
        let mode = 'view' // 'view' | 'date' | 'confirm-remove' | 'confirm-team' | 'confirm-delete'
        let saving = false
        // O que está sendo editado na integração (sobrevive aos redesenhos)
        let draft = integrationOf(users.find((u) => u._id === userId))

        function draw() {
            const user = users.find((u) => u._id === userId)
            dialog.querySelector('.sheet-head h2').textContent = user.name || 'Sem nome'
            dialog.querySelector('.sheet-head p').textContent = user.email ?? ''

            const done = lessonsDone(user._id)
            const doneIds = new Set(done.map((p) => refId(p.lessonId)))
            const groups = groupByModule(lessons.filter((l) => !skipsReset(user, l)))

            body.innerHTML = `
                <div class="section-title">👤 Dados pessoais</div>
                <div class="box detail-rows">
                    <div class="detail-row"><span>Telefone</span>${user.phone ? phoneLink(user.phone) : '<strong>—</strong>'}</div>
                    ${row('Gênero', user.gender)}
                    ${row('Nascimento', formatDate(user.birthdate))}
                </div>

                <div class="section-title">📝 Acompanhamento</div>
                ${integrationHtml()}

                <div class="section-title">🛡️ Membro</div>
                ${membershipHtml(user)}

                ${canManageAvancaiTeam(me) ? `
                    <div class="section-title">👥 Equipe do Avançai</div>
                    ${teamHtml(user)}` : ''}

                <div class="section-title">📊 Progresso por módulo</div>
                ${user.member ? '<p class="muted">✅ É membro: o Avançai está concluído. Acertos e dons só aparecem para o que foi feito no sistema.</p>' : ''}
                <div class="box">
                    ${LESSON_MODULES.filter((m) => groups[m]?.length).map((m) => progressBar(
                        moduleLabel(m),
                        (groups[m] ?? []).filter((l) => user.member || doneIds.has(l._id)).length,
                        (groups[m] ?? []).length,
                    )).join('')}
                    ${tests.length ? progressBar(
                        'TESTES DE DONS',
                        user.member ? tests.length : tests.filter((t) => resultOf(user, t.key)).length,
                        tests.length,
                    ) : ''}
                </div>
                ${user.baptized ? '<p class="muted">💧 Batizado: não faz o RESET, ele começa pelo START.</p>' : ''}

                ${tests.length ? `
                    <div class="section-title">🎁 Testes de dons</div>
                    <div class="box">
                        <ul class="score-list">
                            ${tests.map((t) => {
                                const result = resultOf(user, t.key)
                                return `
                                    <li>
                                        <span>${escapeHtml(t.title)}</span>
                                        <b class="wrap">${result ? `⭐ ${escapeHtml(bestGifts(result))}` : user.member ? 'Sem resultado no sistema' : 'Não fez'}</b>
                                    </li>`
                            }).join('')}
                        </ul>
                    </div>` : ''}

                ${done.length ? `
                    <div class="section-title">✅ Aulas feitas</div>
                    <div class="box">
                        <ul class="score-list">
                            ${done
                                .map((p) => ({ p, lesson: lessons.find((l) => l._id === refId(p.lessonId)) }))
                                .filter(({ lesson }) => lesson)
                                .sort((a, b) => LESSON_MODULES.indexOf(a.lesson.module) - LESSON_MODULES.indexOf(b.lesson.module) || a.lesson.number - b.lesson.number)
                                .map(({ p, lesson }) => `
                                    <li>
                                        <span>${escapeHtml(moduleLabel(lesson.module))} • ${lesson.number}. ${escapeHtml(lesson.title)}</span>
                                        <b>${p.score}/${p.totalQuestions}</b>
                                    </li>`).join('')}
                        </ul>
                    </div>` : ''}

                ${canDeleteUsers(me) && user._id !== me._id ? `
                    <div class="section-title">🗑️ Excluir cadastro</div>
                    ${deleteHtml(user)}` : ''}`

            bindMembership(user)
            bindIntegration(user)
            fillProgress(body)
        }

        function integrationHtml() {
            const options = (list, current) => `
                ${list.includes(current) ? '' : '<option value="" selected>Não informado</option>'}
                ${list.map((v) => `<option ${v === current ? 'selected' : ''}>${v}</option>`).join('')}`
            // Sugestões: os nomes já usados como facilitador
            const names = [...new Set(users.map((u) => u.facilitator).filter((n) => n && n !== NO_FACILITATOR))].sort()
            return `
                <div class="box">
                    <div class="field">
                        <label for="ficha-status">Status</label>
                        <select class="input" id="ficha-status" data-draft="status">${options(STATUSES, draft.status)}</select>
                    </div>
                    <div class="field">
                        <label for="ficha-facilitador">Facilitador</label>
                        <input class="input" id="ficha-facilitador" data-draft="facilitator" list="facilitadores"
                            value="${escapeHtml(draft.facilitator)}" placeholder="Nome do facilitador" autocomplete="off">
                        <datalist id="facilitadores">${names.map((n) => `<option value="${escapeHtml(n)}"></option>`).join('')}</datalist>
                    </div>
                    <div class="field">
                        <label for="ficha-convite">Convite da Graça</label>
                        <select class="input" id="ficha-convite" data-draft="invitationofgrace">${options(INVITATIONS, draft.invitationofgrace)}</select>
                    </div>
                    <div class="field">
                        <label for="ficha-batizado">Batizado</label>
                        <select class="input" id="ficha-batizado" data-draft="baptized">
                            <option value="" ${draft.baptized ? '' : 'selected'}>Não</option>
                            <option value="sim" ${draft.baptized ? 'selected' : ''}>Sim</option>
                        </select>
                    </div>
                    <button type="button" class="btn btn-primary" id="salvar-ficha" ${saving ? 'disabled' : ''}>
                        ${saving ? 'Salvando...' : 'Salvar'}</button>
                </div>`
        }

        function bindIntegration(user) {
            body.querySelectorAll('[data-draft]').forEach((input) => {
                input.addEventListener('input', () => {
                    const key = input.dataset.draft
                    draft[key] = key === 'baptized' ? input.value === 'sim' : input.value
                })
            })
            body.querySelector('#salvar-ficha').addEventListener('click', async () => {
                const fields = { baptized: draft.baptized, facilitator: draft.facilitator.trim() || NO_FACILITATOR }
                if (draft.status) fields.status = draft.status
                if (draft.invitationofgrace) fields.invitationofgrace = draft.invitationofgrace
                saving = true
                draw()
                try {
                    const updated = await userApi.patchIntegration(user._id, fields)
                    users = users.map((u) => (u._id === updated._id ? updated : u))
                    draft = integrationOf(updated)
                    toast('Dados salvos')
                    drawAll()
                } catch (error) {
                    toast(error.message, 'error')
                } finally {
                    saving = false
                    if (dialog.open) draw()
                }
            })
            const on = (id, fn) => body.querySelector(`#${id}`)?.addEventListener('click', fn)
            on('excluir', () => {
                mode = 'confirm-delete'
                draw()
            })
            on('confirmar-excluir', async () => {
                saving = true
                draw()
                try {
                    await userApi.delete(user._id)
                    users = users.filter((u) => u._id !== user._id)
                    progresses = progresses.filter((p) => refId(p.userId) !== user._id)
                    dialog.close()
                    toast(`${user.name} foi excluído(a)`)
                    drawAll()
                } catch (error) {
                    toast(error.message, 'error')
                    saving = false
                    mode = 'view'
                    draw()
                }
            })
        }

        function deleteHtml(user) {
            return `
                <div class="box">
                    <p class="muted">Apaga o cadastro de ${escapeHtml(user.name || 'a pessoa')} no app e no site, junto com o progresso nas aulas e os pedidos de Cura. Não dá para desfazer.</p>
                    ${mode === 'confirm-delete' ? `
                        <div class="inline-confirm">
                            <span>Excluir?</span>
                            <button type="button" class="icon-btn" id="confirmar-excluir" aria-label="Confirmar exclusão" ${saving ? 'disabled' : ''}>${saving ? '…' : '✓'}</button>
                            <button type="button" class="icon-btn" id="cancelar" aria-label="Cancelar" ${saving ? 'disabled' : ''}>✗</button>
                        </div>` : '<button type="button" class="btn btn-danger-outline btn-sm" id="excluir">Excluir cadastro</button>'}
                </div>`
        }

        function membershipHtml(user) {
            const subtitle = !user.member
                ? 'Torne membro quando concluir a integração'
                : user.memberSince ? `Desde ${formatDate(user.memberSince)}` : 'Sem data de entrada'

            let actions
            if (mode === 'date') {
                actions = `
                    <p>Em que data ${escapeHtml(user.name || 'a pessoa')} se tornou membro? Para quem já era membro antes, escolha a data real: ela conta no relatório de novos membros por mês.</p>
                    <div class="field">
                        <label for="membro-desde">Membro desde</label>
                        <input class="input" type="date" id="membro-desde" max="${toDateInput()}"
                            value="${toDateInput(user.memberSince ?? new Date())}">
                    </div>
                    <button type="button" class="btn-link" id="hoje">📅 Usar a data de hoje</button>
                    <div class="row-actions">
                        <button type="button" class="btn btn-outline" id="cancelar" ${saving ? 'disabled' : ''}>Cancelar</button>
                        <button type="button" class="btn btn-primary" id="salvar-data" ${saving ? 'disabled' : ''}>
                            ${saving ? 'Salvando...' : user.member ? 'Salvar data' : 'Tornar membro'}
                        </button>
                    </div>`
            } else if (mode === 'confirm-remove') {
                actions = `
                    <div class="inline-confirm">
                        <span>Remover de membro?</span>
                        <button type="button" class="icon-btn" id="confirmar-remover" aria-label="Confirmar remoção" ${saving ? 'disabled' : ''}>${saving ? '…' : '✓'}</button>
                        <button type="button" class="icon-btn" id="cancelar" aria-label="Cancelar" ${saving ? 'disabled' : ''}>✗</button>
                    </div>`
            } else if (!user.member) {
                actions = '<button type="button" class="btn btn-primary" id="tornar">✋ Tornar membro</button>'
            } else {
                actions = `
                    <div class="row-actions">
                        <button type="button" class="btn btn-outline btn-sm" id="alterar">📅 Alterar data</button>
                        <button type="button" class="btn btn-danger-outline btn-sm" id="remover">Remover de membro</button>
                    </div>`
            }

            return `
                <div class="box">
                    <div class="member-head">
                        <span class="icon" aria-hidden="true">${user.member ? '🛡️' : '🔰'}</span>
                        <div>
                            <strong>${user.member ? 'Membro' : 'Ainda não é membro'}</strong>
                            <small>${subtitle}</small>
                        </div>
                    </div>
                    ${actions}
                </div>`
        }

        // Equipe do Avançai = acesso ao Painel do Professor
        function teamHtml(user) {
            const inTeam = isAvancaiTeam(user)
            let actions
            if (mode === 'confirm-team') {
                actions = `
                    <div class="inline-confirm">
                        <span>Tirar da equipe?</span>
                        <button type="button" class="icon-btn" id="confirmar-equipe" aria-label="Confirmar saída da equipe" ${saving ? 'disabled' : ''}>${saving ? '…' : '✓'}</button>
                        <button type="button" class="icon-btn" id="cancelar" aria-label="Cancelar" ${saving ? 'disabled' : ''}>✗</button>
                    </div>`
            } else if (inTeam) {
                actions = '<button type="button" class="btn btn-danger-outline btn-sm" id="sair-equipe">Tirar da equipe</button>'
            } else {
                actions = `<button type="button" class="btn btn-primary" id="entrar-equipe" ${saving ? 'disabled' : ''}>
                    ${saving ? 'Salvando...' : '👥 Tornar membro da equipe'}</button>`
            }

            return `
                <div class="box">
                    <div class="member-head">
                        <span class="icon" aria-hidden="true">${inTeam ? '👥' : '🔒'}</span>
                        <div>
                            <strong>${inTeam ? 'Faz parte da equipe' : 'Não faz parte da equipe'}</strong>
                            <small>${inTeam ? 'Tem acesso ao Painel do Professor' : 'A equipe acessa o Painel do Professor e acompanha os alunos'}</small>
                        </div>
                    </div>
                    ${actions}
                </div>`
        }

        function bindMembership(user) {
            const on = (id, fn) => body.querySelector(`#${id}`)?.addEventListener('click', fn)
            const setMode = (next) => () => {
                mode = next
                draw()
            }
            on('tornar', setMode('date'))
            on('alterar', setMode('date'))
            on('remover', setMode('confirm-remove'))
            on('cancelar', setMode('view'))
            on('hoje', () => {
                body.querySelector('#membro-desde').value = toDateInput()
            })
            on('salvar-data', () => {
                const value = body.querySelector('#membro-desde').value
                if (!value) return toast('Escolha a data.', 'error')
                save(user, { member: true, memberSince: fromDateInput(value) }, `${user.name} agora é membro`)
            })
            on('confirmar-remover', () => save(user, { member: false }, `${user.name} não é mais membro`))
            on('sair-equipe', setMode('confirm-team'))
            on('entrar-equipe', () => save(user, null, `${user.name} agora faz parte da equipe do Avançai`, true))
            on('confirmar-equipe', () => save(user, null, `${user.name} saiu da equipe do Avançai`, false))
        }

        // fields = null: mexe só na equipe (team = entrar/sair)
        async function save(user, fields, success, team) {
            saving = true
            draw()
            try {
                const updated = fields
                    ? await userApi.patch(user._id, fields)
                    : await userApi.setTeam(user._id, 'avancai', team)
                users = users.map((u) => (u._id === updated._id ? updated : u))
                mode = 'view'
                toast(success)
                drawAll()
            } catch (error) {
                toast(error.message, 'error')
            } finally {
                saving = false
                if (dialog.open) draw()
            }
        }

        draw()
    }

    load()
}

const integrationOf = (user) => ({
    status: user.status ?? '',
    facilitator: user.facilitator && user.facilitator !== NO_FACILITATOR ? user.facilitator : '',
    invitationofgrace: user.invitationofgrace ?? '',
    baptized: Boolean(user.baptized),
})

// Nomes curtos para a legenda da barra
const SHORT = { historia: 'HIST.', reset: 'RESET', start: 'START', cdv: 'CDV', dons: 'DONS' }
const shortLabel = (key, label) => SHORT[key] ?? label

async function copyName(button) {
    const name = button.dataset.copy
    try {
        await navigator.clipboard.writeText(name)
    } catch {
        const area = document.createElement('textarea')
        area.value = name
        document.body.appendChild(area)
        area.select()
        document.execCommand('copy')
        area.remove()
    }
    toast('Nome copiado')
    button.textContent = '✓'
    setTimeout(() => { button.textContent = '📋' }, 1200)
}

// Telefone que abre a conversa no WhatsApp
const phoneLink = (phone) => `
    <a class="tag tag-whatsapp" href="${whatsAppUrl(phone)}" target="_blank" rel="noopener"
        aria-label="Abrir WhatsApp de ${escapeHtml(phone)}">💬 ${escapeHtml(phone)}</a>`

const row = (label, value) => `
    <div class="detail-row"><span>${label}</span><strong>${escapeHtml(value || '—')}</strong></div>`
