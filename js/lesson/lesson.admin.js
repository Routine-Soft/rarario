// Gerenciar aulas (criar, editar, apagar): super_admin, líder e equipe do Avançai
// (espelha lesson_admin_page.dart, lesson_form_dialog.dart e question_editor_dialog.dart).
import { lessonApi } from './lesson.api.js'
import { LESSON_MODULES, moduleLabel, groupByModule, optionLetter } from './lesson.utils.js'
import { escapeHtml, toast, emptyState, openSheet } from '../shared/ui.js'

/**
 * Lista das aulas com editar, apagar e criar.
 * @param {() => object[]} getLessons aulas atuais
 * @param {(lessons: object[]) => void} onChange chamado depois de salvar ou apagar
 */
export function openLessonAdmin(getLessons, onChange) {
    const dialog = openSheet(`
        <div class="sheet-head">
            <div><h2>📚 Aulas</h2><p>As aulas valem para o app e o site.</p></div>
            <button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button>
        </div>
        <div class="sheet-body"></div>
        <div class="sheet-foot">
            <button type="button" class="btn btn-outline" data-close>Fechar</button>
            <button type="button" class="btn btn-primary" data-new>＋ Nova aula</button>
        </div>`)
    dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()))
    const body = dialog.querySelector('.sheet-body')
    let confirming = '' // id da aula com "Apagar?" aberto
    let deleting = false

    function draw() {
        const lessons = getLessons()
        const groups = groupByModule(lessons)
        body.innerHTML = lessons.length
            ? LESSON_MODULES.filter((m) => groups[m]?.length).map((m) => `
                <div class="section-title">${escapeHtml(moduleLabel(m))}</div>
                <div class="box">
                    ${groups[m].map((l) => `
                        <div class="lesson-row">
                            <span>${l.number}. ${escapeHtml(l.title)}
                                <small>${(l.questions ?? []).length} pergunta(s)</small></span>
                            ${confirming === l._id ? `
                                <span class="inline-confirm">Apagar?
                                    <button type="button" class="icon-btn" data-confirm="${l._id}" aria-label="Confirmar exclusão da aula" ${deleting ? 'disabled' : ''}>${deleting ? '…' : '✓'}</button>
                                    <button type="button" class="icon-btn" data-cancel aria-label="Cancelar" ${deleting ? 'disabled' : ''}>✗</button>
                                </span>` : `
                                <span class="lesson-actions">
                                    <button type="button" class="icon-btn" data-edit="${l._id}" aria-label="Editar a aula ${escapeHtml(l.title)}">✏️</button>
                                    <button type="button" class="icon-btn" data-delete="${l._id}" aria-label="Apagar a aula ${escapeHtml(l.title)}">🗑️</button>
                                </span>`}
                        </div>`).join('')}
                </div>`).join('')
            : emptyState({ icon: '📚', message: 'Nenhuma aula cadastrada.' })
    }

    const edit = (lesson) => openLessonForm(lesson, getLessons(), (saved) => {
        onChange([...getLessons().filter((l) => l._id !== saved._id), saved])
        draw()
    })

    dialog.querySelector('[data-new]').addEventListener('click', () => edit(null))

    body.addEventListener('click', async (event) => {
        const button = event.target.closest('button')
        if (!button) return
        if (button.dataset.edit) return edit(getLessons().find((l) => l._id === button.dataset.edit))
        if (button.dataset.delete) {
            confirming = button.dataset.delete
            return draw()
        }
        if (button.hasAttribute('data-cancel')) {
            confirming = ''
            return draw()
        }
        const id = button.dataset.confirm
        if (!id) return
        deleting = true
        draw()
        try {
            await lessonApi.delete(id)
            onChange(getLessons().filter((l) => l._id !== id))
            toast('Aula apagada')
            confirming = ''
        } catch (error) {
            toast(error.message, 'error')
        } finally {
            deleting = false
            draw()
        }
    })

    draw()
}

const emptyQuestion = () => ({ statement: '', options: ['', ''], correctOptionIndex: 0 })

function openLessonForm(lesson, lessons, onSaved) {
    const nextNumber = (module) => Math.max(0, ...lessons.filter((l) => l.module === module).map((l) => l.number)) + 1
    const form = {
        module: lesson?.module ?? 'historia',
        number: lesson?.number ?? nextNumber('historia'),
        title: lesson?.title ?? '',
        videoUrl: lesson?.videoUrl ?? '',
        image: lesson?.image ?? '',
        content: lesson?.content ?? '',
        questions: (lesson?.questions ?? []).map((q) => ({
            statement: q.statement,
            options: [...q.options],
            correctOptionIndex: q.correctOptionIndex ?? 0,
        })),
    }

    const dialog = openSheet(`
        <div class="sheet-head">
            <div><h2>${lesson ? 'Editar aula' : 'Nova aula'}</h2></div>
            <button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button>
        </div>
        <div class="sheet-body">
            <div class="field">
                <label for="aula-modulo">Módulo</label>
                <select class="input" id="aula-modulo" data-field="module">
                    ${LESSON_MODULES.map((m) => `<option value="${m}" ${m === form.module ? 'selected' : ''}>${escapeHtml(moduleLabel(m))}</option>`).join('')}
                </select>
            </div>
            <div class="field">
                <label for="aula-numero">Número da aula no módulo</label>
                <input class="input" id="aula-numero" data-field="number" type="number" min="1" inputmode="numeric" value="${form.number}">
            </div>
            <div class="field">
                <label for="aula-titulo">Título</label>
                <input class="input" id="aula-titulo" data-field="title" value="${escapeHtml(form.title)}">
            </div>
            <div class="field">
                <label for="aula-video">Link do vídeo (opcional)</label>
                <input class="input" id="aula-video" data-field="videoUrl" type="url" value="${escapeHtml(form.videoUrl)}">
            </div>
            <div class="field">
                <label for="aula-imagem">Link da imagem (opcional)</label>
                <input class="input" id="aula-imagem" data-field="image" type="url" value="${escapeHtml(form.image)}">
            </div>
            <div class="field">
                <label for="aula-conteudo">Conteúdo</label>
                <textarea class="input" id="aula-conteudo" data-field="content" rows="10">${escapeHtml(form.content)}</textarea>
            </div>
            <div class="section-title">❓ Perguntas</div>
            <div class="stack" data-questions></div>
            <button type="button" class="btn btn-outline" data-add-question>＋ Adicionar pergunta</button>
            <div class="alert alert-error" data-error hidden></div>
        </div>
        <div class="sheet-foot">
            <button type="button" class="btn btn-outline" data-close>Cancelar</button>
            <button type="button" class="btn btn-primary" data-save>Salvar</button>
        </div>`)
    dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()))
    const list = dialog.querySelector('[data-questions]')

    function drawQuestions() {
        list.innerHTML = form.questions.map((q, i) => `
            <div class="box">
                <div class="field">
                    <label for="p${i}">Pergunta ${i + 1}</label>
                    <textarea class="input" id="p${i}" data-q="${i}" rows="2">${escapeHtml(q.statement)}</textarea>
                </div>
                <small class="muted">Marque a opção certa.</small>
                ${q.options.map((option, j) => `
                    <div class="option-row">
                        <input type="radio" name="certa${i}" data-right="${i}" value="${j}" ${q.correctOptionIndex === j ? 'checked' : ''}
                            aria-label="Opção ${optionLetter(j)} é a certa">
                        <input class="input" data-q="${i}" data-o="${j}" value="${escapeHtml(option)}" placeholder="Opção ${optionLetter(j)}"
                            aria-label="Texto da opção ${optionLetter(j)}">
                        <button type="button" class="icon-btn" data-remove-option="${i}:${j}" aria-label="Remover opção ${optionLetter(j)}" ${q.options.length <= 2 ? 'disabled' : ''}>✗</button>
                    </div>`).join('')}
                <div class="row-actions">
                    <button type="button" class="btn btn-outline btn-sm" data-add-option="${i}">＋ Opção</button>
                    <button type="button" class="btn btn-danger-outline btn-sm" data-remove-question="${i}">Remover pergunta</button>
                </div>
            </div>`).join('')
    }

    dialog.addEventListener('input', ({ target }) => {
        const { field, q, o, right } = target.dataset
        if (field) form[field] = target.value
        if (right !== undefined) form.questions[right].correctOptionIndex = Number(target.value)
        else if (q !== undefined && o !== undefined) form.questions[q].options[o] = target.value
        else if (q !== undefined) form.questions[q].statement = target.value
    })
    // Aula nova: trocar o módulo sugere o próximo número dele
    dialog.querySelector('#aula-modulo').addEventListener('change', (event) => {
        if (lesson) return
        form.number = nextNumber(event.target.value)
        dialog.querySelector('#aula-numero').value = form.number
    })
    dialog.querySelector('[data-add-question]').addEventListener('click', () => {
        form.questions.push(emptyQuestion())
        drawQuestions()
    })
    list.addEventListener('click', (event) => {
        const button = event.target.closest('button')
        if (!button) return
        const { addOption, removeOption, removeQuestion } = button.dataset
        if (addOption !== undefined) form.questions[addOption].options.push('')
        if (removeQuestion !== undefined) form.questions.splice(Number(removeQuestion), 1)
        if (removeOption) {
            const [i, j] = removeOption.split(':').map(Number)
            const question = form.questions[i]
            question.options.splice(j, 1)
            // a marcação continua na mesma resposta
            if (question.correctOptionIndex > j) question.correctOptionIndex--
            else if (question.correctOptionIndex === j) question.correctOptionIndex = 0
        }
        drawQuestions()
    })

    const save = dialog.querySelector('[data-save]')
    save.addEventListener('click', async () => {
        const error = dialog.querySelector('[data-error]')
        const showError = (message) => {
            error.textContent = message
            error.hidden = false
            error.scrollIntoView({ block: 'nearest' })
        }
        const fields = {
            ...form,
            number: Number(form.number),
            title: form.title.trim(),
            videoUrl: form.videoUrl.trim(),
            image: form.image.trim() || null,
        }
        if (!fields.title) return showError('Escreva o título da aula.')
        if (!Number.isInteger(fields.number) || fields.number < 1) return showError('O número da aula precisa ser 1 ou mais.')
        if (!fields.content.trim()) return showError('Escreva o conteúdo da aula.')
        if (fields.questions.some((q) => !q.statement.trim() || q.options.some((o) => !o.trim()))) {
            return showError('Preencha todas as perguntas e opções (ou remova as vazias).')
        }

        error.hidden = true
        save.disabled = true
        save.textContent = 'Salvando...'
        try {
            const saved = lesson ? await lessonApi.update(lesson._id, fields) : await lessonApi.create(fields)
            toast(lesson ? 'Aula atualizada' : 'Aula criada')
            onSaved(saved)
            dialog.close()
        } catch (failure) {
            showError(failure.message)
            save.disabled = false
            save.textContent = 'Salvar'
        }
    })

    drawQuestions()
}
