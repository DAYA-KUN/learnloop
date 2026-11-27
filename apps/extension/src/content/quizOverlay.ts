export type QuizQuestion = {
  id: number;
  question_type: string;
  prompt: string;
  explanation?: string;
  options: { id: number; label: string; text: string }[];
};

export type QuizShowOptions = {
  topicName: string;
  questionNumber: number;
  totalQuestions: number;
  question: QuizQuestion;
  allowSkip: boolean;
  /** Must answer correctly before Continue is shown (default true). */
  requireCorrect?: boolean;
  onSubmit: (optionId: number | null, freeText?: string) => Promise<any>;
  onSkip: () => Promise<void>;
  onContinue: () => void;
};

export function showQuizOverlay(opts: QuizShowOptions) {
  hideQuizOverlay();
  const requireCorrect = opts.requireCorrect !== false;
  const maxAttempts = Math.max(1, opts.question.options?.length || 4);
  let attempt = 0;
  const wrongIds = new Set<number>();

  const root = document.createElement("div");
  root.id = "learnloop-quiz-root";
  root.innerHTML = `
    <div class="ll-quiz-card">
      ${
        opts.allowSkip
          ? `<button id="ll-skip" class="ll-skip-corner" title="Skip for now">Skip</button>`
          : ""
      }
      <div class="ll-quiz-top">
        <span class="ll-pill">Question ${opts.questionNumber}</span>
        <span class="ll-topic">${escapeHtml(opts.topicName)}</span>
      </div>
      <h3 class="ll-prompt">${escapeHtml(opts.question.prompt)}</h3>
      <p class="ll-hint" id="ll-hint">
        ${
          requireCorrect
            ? "Answer correctly to continue — or Skip to postpone. Wrong answers are not revealed."
            : "Answer to continue watching. Skip postpones this question."
        }
      </p>
      <div class="ll-options" id="ll-options"></div>
      <div class="ll-feedback" id="ll-feedback" hidden></div>
      <div class="ll-actions">
        <button id="ll-submit" class="ll-btn ll-btn-primary">Submit answer</button>
        <button id="ll-continue" class="ll-btn ll-btn-primary" hidden>Continue watching</button>
      </div>
    </div>
  `;
  document.documentElement.appendChild(root);

  const optionsEl = root.querySelector("#ll-options")!;
  let selected: number | null = null;
  const optionButtons = new Map<number, HTMLButtonElement>();

  opts.question.options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.className = "ll-option";
    btn.dataset.optionId = String(opt.id);
    btn.innerHTML = `<span class="ll-opt-label">${escapeHtml(opt.label)}</span><span>${escapeHtml(opt.text)}</span>`;
    btn.addEventListener("click", () => {
      if (wrongIds.has(opt.id) || btn.disabled) return;
      selected = opt.id;
      optionsEl.querySelectorAll(".ll-option").forEach((el) => el.classList.remove("selected"));
      btn.classList.add("selected");
    });
    optionsEl.appendChild(btn);
    optionButtons.set(opt.id, btn);
  });

  const submitBtn = root.querySelector("#ll-submit") as HTMLButtonElement;
  const skipBtn = root.querySelector("#ll-skip") as HTMLButtonElement | null;
  const continueBtn = root.querySelector("#ll-continue") as HTMLButtonElement;
  const feedback = root.querySelector("#ll-feedback") as HTMLElement;
  const hint = root.querySelector("#ll-hint") as HTMLElement;

  submitBtn.addEventListener("click", async () => {
    if (selected == null) {
      feedback.hidden = false;
      feedback.textContent = "Select an answer.";
      feedback.className = "ll-feedback warn";
      return;
    }
    if (wrongIds.has(selected)) {
      feedback.hidden = false;
      feedback.textContent = "You already tried that option. Pick another.";
      feedback.className = "ll-feedback warn";
      return;
    }

    submitBtn.disabled = true;
    attempt += 1;
    const result = await opts.onSubmit(selected);
    feedback.hidden = false;

    if (result.is_correct) {
      feedback.className = "ll-feedback ok";
      feedback.innerHTML = `<strong>Correct</strong><p>${escapeHtml(
        result.message || "Great work — you can continue watching."
      )}</p>`;
      // Only reveal explanation after a correct answer
      if (result.explanation) {
        feedback.innerHTML += `<p>${escapeHtml(result.explanation)}</p>`;
      }
      submitBtn.hidden = true;
      if (skipBtn) skipBtn.hidden = true;
      continueBtn.hidden = false;
      optionButtons.forEach((btn) => {
        btn.disabled = true;
      });
      return;
    }

    // Wrong — do NOT reveal the correct answer; allow another attempt
    wrongIds.add(selected);
    const wrongBtn = optionButtons.get(selected);
    if (wrongBtn) {
      wrongBtn.classList.add("ll-option-wrong");
      wrongBtn.classList.remove("selected");
      wrongBtn.disabled = true;
    }
    selected = null;

    const remaining = maxAttempts - attempt;
    feedback.className = "ll-feedback bad";
    feedback.innerHTML = `<strong>Not correct</strong><p>${escapeHtml(
      result.message || "Try another option. The correct answer is not shown yet."
    )}</p>`;
    hint.textContent = `Attempt ${attempt} of ${maxAttempts}. ${
      remaining > 0 ? "Pick a different option." : "Keep trying — video stays paused until correct."
    }`;
    submitBtn.disabled = false;
    submitBtn.textContent = remaining > 0 ? "Try again" : "Try again";
  });

  skipBtn?.addEventListener("click", async () => {
    skipBtn.disabled = true;
    submitBtn.disabled = true;
    await opts.onSkip();
    hideQuizOverlay();
    opts.onContinue();
  });

  continueBtn.addEventListener("click", () => {
    hideQuizOverlay();
    opts.onContinue();
  });
}

export function hideQuizOverlay() {
  document.getElementById("learnloop-quiz-root")?.remove();
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
