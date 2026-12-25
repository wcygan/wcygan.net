import { Link } from "@tanstack/react-router";
import { getInterviewQuestions } from "~/lib/services/blog";

export function InterviewQuestionList() {
  const questions = getInterviewQuestions();

  return (
    <div className="pieces-sources">
      <ul>
        {questions.map((question) => (
          <li key={question.slug}>
            <Link to="/$slug" params={{ slug: question.slug }}>
              {question.title}
            </Link>
            <span>{question.description}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
