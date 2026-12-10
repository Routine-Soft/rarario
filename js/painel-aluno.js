// Painel do Aluno: aulas do Avançai agrupadas por módulo, com os acertos de
// cada uma, e por último os Testes dos Dons; abre a aula para estudar e
// responder (espelha lesson_page.dart). Batizado vê o RESET esmaecido: abre a
// aula, mas não responde o questionário (já começa no START).
import { mountPanel } from './shared/painel.js'
import { updateSession } from './shared/session.js'
import { lessonApi } from './lesson/lesson.api.js'
import { giftTestApi, resultOf, bestGifts } from './gift/gift.api.js'
import { openGiftTest } from './gift/gift.sheet.js'
import {
    LESSON_MODULES, isDispensed, firstStartLesson, moduleLabel, groupByModule, refId, optionLetter,
    lessonSubtitle, lessonContentHtml, bindVideo,
} from './lesson/lesson.utils.js'
import {
    escapeHtml, toast, skeletons, emptyState, progressBar, fillProgress, openSheet, formatDate,
} from './shared/ui.js'

mountPanel({ title: 'Painel do Aluno', render: renderAluno })

function renderAluno(main, user) {
    let lessons = []
    let mine = [] // progresso do aluno logado
    let catalog = { answers: [], tests: [] } // Testes dos Dons

    const firstName = escapeHtml(String(user.name ?? '').split(' ')[0])
    main.innerHTML = `
        <section class="card hero">
            <span class="badge-step">AVANÇAI</span>
            <h1>Olá${firstName ? `, ${firstName}` : ''}! 👋</h1>
            <p>${user.member ? 'Aqui ficam as aulas do Avançai, para consultar quando quiser.' : 'Ao terminar todas as aulas, você se tornará membro no culto da família. 1º domingo de cada mês.'}</p>
            <div id="geral"></div>
        </section>
        <div class="stack" id="modulos">${skeletons(3)}</div>`

    const geral = main.querySelector('#geral')
    const modulos = main.querySelector('#modulos')

    const progressOf = (lessonId) => mine.find((p) => refId(p.lessonId) === lessonId)
    // Membro já concluiu o Avançai (mesmo quem fez no papel, sem notas aqui)
    const isDone = (lesson) => Boolean(user.member) || isDispensed(user, lesson) || Boolean(progressOf(lesson._id))

    async function load() {
        try {
            ;[lessons, mine, catalog] = await Promise.all([
                lessonApi.getAll(),
                lessonApi.getMyProgress(),
                giftTestApi.getCatalog(),
            ])
            draw()
        } catch (error) {
            geral.innerHTML = ''
            modulos.innerHTML = emptyState({
                icon: '⚠️',
                message: error.message,
                action: '<button class="btn btn-primary" id="tentar">Tentar de novo</button>',
            })
            modulos.querySelector('#tentar').addEventListener('click', () => {
                modulos.innerHTML = skeletons(3)
                load()
            })
        }
    }

    function draw() {
        const visible = lessons
        const groups = groupByModule(visible)
        const tests = catalog.tests ?? []
        const testsDone = user.member ? tests.length : tests.filter((t) => resultOf(user, t.key)).length
        // Os testes dos dons contam no total, junto com as aulas
        const total = visible.length + tests.length
        const done = visible.filter(isDone).length + testsDone
        const start = user.baptized && !user.member ? firstStartLesson(lessons) : null
        geral.innerHTML = (total ? progressBar('Seu progresso', done, total) : '') + (user.member ? `
            <div class="box info-card" role="note">
                <span aria-hidden="true">✅</span>
                <p>Você é membro: o <strong>Avançai está concluído</strong>. As aulas continuam abertas para consulta.</p>
            </div>` : '') + (start ? `
            <div class="box info-card" role="note">
                <span aria-hidden="true">💧</span>
                <p>Como você já é batizado(a), começa pelo <strong>START</strong>, na <strong>aula ${start.number}</strong>. O RESET não precisa fazer.</p>
            </div>` : '')

        const filled = LESSON_MODULES.filter((m) => groups[m]?.length)
        if (!filled.length && !tests.length) {
            modulos.innerHTML = emptyState({ icon: '📚', message: 'Nenhuma aula disponível ainda. Volte em breve!' })
            return
        }

        // Mantém aberto o módulo que o aluno já tinha aberto
        const abertos = new Set([...modulos.querySelectorAll('details[open]')].map((d) => d.dataset.module))

        modulos.innerHTML = filled.map((module, i) => {
            const list = groups[module]
            const count = list.filter(isDone).length
            const dispensed = list.every((l) => isDispensed(user, l))
            return `
                <details class="card module ${dispensed ? 'dispensed' : ''}" data-module="${module}" ${abertos.has(module) ? 'open' : ''}
                    style="animation-delay:${i * 60}ms">
                    <summary>
                        ${progressBar(dispensed ? `${moduleLabel(module)} (não precisa fazer)` : moduleLabel(module), count, list.length)}
                        <span class="chevron" aria-hidden="true">❯</span>
                    </summary>
                    <ul class="lesson-list">
                        ${list.map(lessonItem).join('')}
                    </ul>
                </details>`
        }).join('') + (tests.length ? `
                <details class="card module" data-module="dons" ${abertos.has('dons') ? 'open' : ''}
                    style="animation-delay:${filled.length * 60}ms">
                    <summary>
                        ${progressBar('TESTES DE DONS', testsDone, tests.length)}
                        <span class="chevron" aria-hidden="true">❯</span>
                    </summary>
                    <ul class="lesson-list">
                        ${tests.map(testItem).join('')}
                    </ul>
                </details>` : '')

        modulos.querySelectorAll('[data-test]').forEach((button) => {
            button.addEventListener('click', () => {
                openGiftTest({
                    test: tests.find((t) => t.key === button.dataset.test),
                    answers: catalog.answers,
                    user,
                    onSaved: (updated) => {
                        user = updated
                        updateSession({ user: updated })
                        draw()
                    },
                })
            })
        })
        modulos.querySelectorAll('[data-lesson]').forEach((button) => {
            button.addEventListener('click', () => {
                openStudy(lessons.find((l) => l._id === button.dataset.lesson))
            })
        })
        fillProgress(main)
    }

    function lessonItem(lesson) {
        const progress = progressOf(lesson._id)
        const dispensed = isDispensed(user, lesson)
        return `
            <li>
                <button type="button" class="lesson-item ${isDone(lesson) ? 'done' : ''}" data-lesson="${lesson._id}">
                    <span class="lesson-num" aria-hidden="true">${isDone(lesson) ? '✓' : lesson.number}</span>
                    <span class="lesson-info">
                        <strong>${escapeHtml(lesson.title)}</strong>
                        <span>${dispensed
                            ? 'Dispensada (batizado) • só leitura'
                            : progress
                            ? `Acertos: ${progress.score}/${progress.totalQuestions}`
                            : `Aula ${lesson.number} • ${user.member ? 'concluída' : 'não iniciada'}`}</span>
                    </span>
                    <span class="chevron" aria-hidden="true">❯</span>
                </button>
            </li>`
    }

    function testItem(test, i) {
        const result = resultOf(user, test.key)
        return `
            <li>
                <button type="button" class="lesson-item ${result || user.member ? 'done' : ''}" data-test="${test.key}">
                    <span class="lesson-num" aria-hidden="true">${result || user.member ? '✓' : i + 1}</span>
                    <span class="lesson-info">
                        <strong>${escapeHtml(test.title)}</strong>
                        <span>${result
                            ? `Mais forte: ${escapeHtml(bestGifts(result))} • ${formatDate(result.completedAt)}`
                            : `${test.questions.length} perguntas • ${user.member ? 'sem resultado no sistema' : 'não iniciado'}`}</span>
                    </span>
                    <span class="chevron" aria-hidden="true">❯</span>
                </button>
            </li>`
    }

    // Aluno estuda a aula e responde as perguntas (lesson_study_dialog.dart)
    function openStudy(lesson) {
        const dispensed = isDispensed(user, lesson)
        const questions = dispensed ? [] : lesson.questions ?? []
        const selected = new Map() // questionIndex -> optionIndex
        let result = null

        const dialog = openSheet(`
            <div class="sheet-head">
                <div>
                    <h2>${escapeHtml(lesson.title)}</h2>
                    <p>${escapeHtml(lessonSubtitle(lesson))}</p>
                </div>
                <button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button>
            </div>
            <div class="sheet-body"></div>
            <div class="sheet-foot"></div>`)

        const body = dialog.querySelector('.sheet-body')
        const foot = dialog.querySelector('.sheet-foot')
        dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())

        const isCorrect = (q) => result?.answers.find((a) => a.questionIndex === q)?.isCorrect

        function drawBody() {
            const pct = result?.total ? Math.round((result.score / result.total) * 100) : 0
            body.innerHTML = `
                ${result ? `
                    <div class="box result" role="status">
                        <div class="ring" style="--pct:${pct}"><span>${pct}%</span></div>
                        <div><small>Resultado</small><strong>${result.score} de ${result.total} acertos</strong></div>
                    </div>` : ''}
                ${lessonContentHtml(lesson)}
                ${dispensed && lesson.questions?.length ? '<p class="muted">💧 Você é batizado(a) e não responde o questionário do RESET. A aula está aberta só para consulta.</p>' : ''}
                ${questions.length ? `
                    <div class="section-title">
                        <span>❓ Questões</span>
                        ${result ? '' : `<span id="contador">${selected.size}/${questions.length}</span>`}
                    </div>
                    ${questions.map(questionHtml).join('')}` : ''}`
            bindVideo(body)
            body.querySelectorAll('input[type="radio"]').forEach((input) => {
                input.addEventListener('change', () => {
                    selected.set(Number(input.dataset.q), Number(input.value))
                    const contador = body.querySelector('#contador')
                    if (contador) contador.textContent = `${selected.size}/${questions.length}`
                    drawFoot()
                })
            })
        }

        function questionHtml(question, q) {
            const correct = isCorrect(q)
            return `
                <fieldset class="box question">
                    <legend class="sr-only">Questão ${q + 1}</legend>
                    <div class="question-head">
                        <span>${q + 1}. ${escapeHtml(question.statement)}</span>
                        ${correct === undefined ? '' : `<span title="${correct ? 'Acertou' : 'Errou'}" aria-label="${correct ? 'Acertou' : 'Errou'}">${correct ? '✅' : '❌'}</span>`}
                    </div>
                    ${question.options.map((option, o) => `
                        <label class="option">
                            <input type="radio" name="q${q}" value="${o}" data-q="${q}"
                                ${selected.get(q) === o ? 'checked' : ''} ${result ? 'disabled' : ''}>
                            <span class="letter" aria-hidden="true">${optionLetter(o)}</span>
                            <span>${escapeHtml(option)}</span>
                        </label>`).join('')}
                </fieldset>`
        }

        function drawFoot(sending = false) {
            if (result) {
                foot.innerHTML = `
                    <button type="button" class="btn btn-outline" id="refazer">↻ Refazer</button>
                    <button type="button" class="btn btn-primary" id="concluir">✓ Concluir</button>`
                foot.querySelector('#refazer').addEventListener('click', () => {
                    result = null
                    selected.clear()
                    drawBody()
                    drawFoot()
                    dialog.scrollTop = 0
                })
                foot.querySelector('#concluir').addEventListener('click', () => dialog.close())
                return
            }
            const allAnswered = selected.size === questions.length
            foot.innerHTML = `
                <button type="button" class="btn btn-outline" id="fechar">Fechar</button>
                ${questions.length ? `
                    <button type="button" class="btn btn-primary" id="enviar" ${allAnswered && !sending ? '' : 'disabled'}>
                        ${sending ? 'Enviando...' : '➤ Enviar'}
                    </button>` : ''}`
            foot.querySelector('#fechar').addEventListener('click', () => dialog.close())
            foot.querySelector('#enviar')?.addEventListener('click', submit)
        }

        async function submit() {
            drawFoot(true)
            try {
                const answers = [...selected].map(([questionIndex, selectedOptionIndex]) => ({ questionIndex, selectedOptionIndex }))
                result = await lessonApi.submit(lesson._id, answers)
                mine = [...mine.filter((p) => refId(p.lessonId) !== lesson._id), result.progress]
                drawBody()
                drawFoot()
                dialog.scrollTop = 0
                draw()
                toast('Respostas enviadas!')
            } catch (error) {
                toast(error.message, 'error')
                drawFoot()
            }
        }

        drawBody()
        drawFoot()
    }

    load()
}
