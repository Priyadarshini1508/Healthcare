import json
import re

from .config import BASE_DIR
from .llm_service import llm_service
from .prompts import FAQ_ASSISTANT_PROMPT
from .schemas import FAQResponse, PolicySource


POLICY_FILE = (
    BASE_DIR
    / "knowledge_base"
    / "clinic_policies.json"
)


FAQ_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "answer": {
            "type": "STRING"
        },
        "sourceIds": {
            "type": "ARRAY",
            "items": {
                "type": "STRING"
            }
        },
        "grounded": {
            "type": "BOOLEAN"
        }
    },
    "required": [
        "answer",
        "sourceIds",
        "grounded"
    ]
}


class FAQAssistant:

    def __init__(self):

        self.policies = self.load_policies()

    # =====================================
    # 1. LOAD KNOWLEDGE BASE
    # =====================================

    def load_policies(self):

        with open(
            POLICY_FILE,
            "r",
            encoding="utf-8"
        ) as file:

            return json.load(file)

    # =====================================
    # 2. NORMALIZE TEXT
    # =====================================

    @staticmethod
    def normalize(text):

        return " ".join(
            re.findall(
                r"[a-z0-9]+",
                text.lower()
            )
        )

    # =====================================
    # 3. RETRIEVE RELEVANT POLICIES
    # =====================================

    def retrieve_policies(
        self,
        question,
        top_k=3
    ):

        normalized_question = self.normalize(
            question
        )

        question_words = set(
            normalized_question.split()
        )

        scored_policies = []

        for policy in self.policies:

            score = 0

            for keyword in policy.get("keywords", []):

                normalized_keyword = self.normalize(
                    keyword
                )

                if (
                    f" {normalized_keyword} "
                    in f" {normalized_question} "
                ):
                    score += 3

            title_words = set(
                self.normalize(
                    policy["title"]
                ).split()
            )

            score += len(
                question_words.intersection(
                    title_words - {
                        "and", "the", "of",
                        "clinic", "policy",
                        "appointment"
                    }
                )
            )

            if score > 0:

                scored_policies.append(
                    (score, policy)
                )

        scored_policies.sort(
            key=lambda item: item[0],
            reverse=True
        )

        return [
            policy
            for _, policy in scored_policies[:top_k]
        ]

    # =====================================
    # 4. GENERATE POLICY-GROUNDED ANSWER
    # =====================================

    async def answer(self, question):

        question = question.strip()

        if not question:

            return FAQResponse(
                answer="Please enter a question.",
                sources=[],
                grounded=False
            )

        retrieved_policies = self.retrieve_policies(
            question
        )

        if not retrieved_policies:

            return FAQResponse(
                answer=(
                    "I could not find relevant information "
                    "in the clinic policy knowledge base. "
                    "Please contact the clinic administration "
                    "for further assistance."
                ),
                sources=[],
                grounded=False
            )

        context = [
            {
                "id": policy["id"],
                "title": policy["title"],
                "content": policy["content"]
            }
            for policy in retrieved_policies
        ]

        prompt = json.dumps(
            {
                "question": question,
                "retrievedPolicies": context,
                "instruction": (
                    "Answer using only the retrieved "
                    "policies. Return the answer, "
                    "supporting source IDs and whether "
                    "the answer is grounded."
                )
            },
            ensure_ascii=False
        )

        result = await llm_service.generate(
            prompt=prompt,
            system_instruction=FAQ_ASSISTANT_PROMPT,
            response_schema=FAQ_RESPONSE_SCHEMA
        )

        generated = result["data"]

        # =====================================
        # 5. VALIDATE SOURCE REFERENCES
        # =====================================

        valid_policies = {
            policy["id"]: policy
            for policy in retrieved_policies
        }

        sources = []

        source_ids = generated.get("sourceIds", [])

        if not isinstance(source_ids, list):
            source_ids = []

        for source_id in source_ids:

            if not isinstance(source_id, str):
                continue

            if source_id in valid_policies:

                policy = valid_policies[source_id]

                source = PolicySource(
                    id=policy["id"],
                    title=policy["title"]
                )

                if source not in sources:
                    sources.append(source)

        grounded = (
            generated.get("grounded") is True
            and bool(sources)
        )

        answer = generated.get("answer", "")

        if (
            not grounded
            or not isinstance(answer, str)
            or not answer.strip()
        ):

            return FAQResponse(
                answer=(
                    "The available clinic policies do not "
                    "provide sufficient information to "
                    "answer this question reliably. "
                    "Please contact clinic administration."
                ),
                sources=[],
                grounded=False
            )

        return FAQResponse(
            answer=answer.strip(),
            sources=sources,
            grounded=True
        )


faq_assistant = FAQAssistant()