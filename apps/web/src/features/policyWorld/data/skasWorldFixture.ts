import type { WorldData } from '../types';

// The SKAS 2026 example's world, built by buildWorldData from apps/api/fixtures/skas-2026/project.json (original =
// version 1, amended = version 3). For other lanes' tests, dev previews and e2e mocks. skasWorldFixture.test.ts fails
// when it drifts from the builder; regenerate it from that test's expected value.

export const skasWorldData: WorldData = {
  "projectId": "p-db4d239b",
  "policyTitle": "SKAS 2026",
  "hasAmendment": true,
  "citizens": [
    {
      "id": "CZ-0001",
      "displayName": "Azlan bin Rahman",
      "age": 16,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4230,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate S Pay Global account in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to install S Pay Global app",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can install S Pay Global app in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Acts in time to acknowledge before the deadline in clause 10",
              "kind": "deadline"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Acts in time to acknowledge before the deadline in clause 10",
              "kind": "deadline"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        }
      }
    },
    {
      "id": "CZ-0002",
      "displayName": "Nicholas anak Sendi",
      "age": 21,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 4230,
        "age": 21,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": false,
        "appAccess": "not_usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "after_deadline",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0003",
      "displayName": "Goh Jun Hao",
      "age": 22,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 4230,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": false,
        "appAccess": "unknown",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0004",
      "displayName": "Noraini binti Hamid",
      "age": 16,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5000,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "after_deadline",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "blocked",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "9",
          "text": "Can't use the app and clause 9 allows no other way to activate S Pay Global account"
        },
        "amended": {
          "clauseRef": "10",
          "text": "Acts after the deadline to acknowledge, and clause 10 does not cover late claims"
        }
      },
      "change": "changed_other",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "blocked",
              "text": "Can't use the app and clause 9 allows no other way to activate S Pay Global account",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate at a counter, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge at a counter, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Acts after the deadline to acknowledge, and clause 10 does not cover late claims",
              "kind": "deadline"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0005",
      "displayName": "Edward anak Ladi",
      "age": 21,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 5000,
        "age": 21,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate S Pay Global account in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to install S Pay Global app",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can install S Pay Global app in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Acts in time to acknowledge before the deadline in clause 10",
              "kind": "deadline"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Acts in time to acknowledge before the deadline in clause 10",
              "kind": "deadline"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        }
      }
    },
    {
      "id": "CZ-0006",
      "displayName": "Thilaga a/p Perumal",
      "age": 22,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5000,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": false,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "after_deadline",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0007",
      "displayName": "Wong Mei Hua",
      "age": 16,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5001,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "after_deadline",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0008",
      "displayName": "Ng Kah Wai",
      "age": 21,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5001,
        "age": 21,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": false,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0009",
      "displayName": "Hafizah binti Kassim",
      "age": 22,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 5001,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Selangor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0010",
      "displayName": "Haziq bin Salleh",
      "age": 21,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5000,
        "age": 21,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "unclear",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "9",
          "text": "Whether they can use the app is not known, so clause 9 can't be checked"
        },
        "amended": {
          "clauseRef": "9",
          "text": "Can activate at a counter, as clause 9 allows"
        }
      },
      "change": "newly_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 9 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate at a counter, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge at a counter, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Acts in time to acknowledge before the deadline in clause 10",
              "kind": "deadline"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        }
      }
    },
    {
      "id": "CZ-0011",
      "displayName": "Lee Wei Ming",
      "age": 16,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 4230,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": false,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0001",
      "displayName": "Siti Mariam binti Salleh",
      "age": 22,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4230,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "9",
          "text": "Whether they can use the app is not known, so clause 9 can't be checked"
        },
        "amended": {
          "clauseRef": "9",
          "text": "Whether they can use the app is not known, so clause 9 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 9 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 9 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0002",
      "displayName": "Amir Hakim bin Othman",
      "age": 16,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4230,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "after_deadline",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "9",
          "text": "Can't use the app and clause 9 allows no other way to activate S Pay Global account"
        },
        "amended": {
          "clauseRef": "9",
          "text": "Can't use the app or reach a counter and clause 9 allows no other way to activate"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "blocked",
              "text": "Can't use the app and clause 9 allows no other way to activate S Pay Global account",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "blocked",
              "text": "Can't use the app or reach a counter and clause 9 allows no other way to activate",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0003",
      "displayName": "Goh Kah Wai",
      "age": 16,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5000,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": false,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0004",
      "displayName": "Magdalene anak Sibat",
      "age": 16,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 4230,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": false,
        "appAccess": "unknown",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Selangor",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0005",
      "displayName": "Zulaikha binti Kassim",
      "age": 22,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5000,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "blocked",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "9",
          "text": "Can't use the app and clause 9 allows no other way to activate S Pay Global account"
        },
        "amended": {
          "clauseRef": "9",
          "text": "Can activate at a counter, as clause 9 allows"
        }
      },
      "change": "newly_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "blocked",
              "text": "Can't use the app and clause 9 allows no other way to activate S Pay Global account",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate at a counter, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge at a counter, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Acts in time to acknowledge before the deadline in clause 10",
              "kind": "deadline"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        }
      }
    },
    {
      "id": "CZ-R2-0006",
      "displayName": "Lim Siew Ling",
      "age": 21,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4230,
        "age": 21,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "after_deadline",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "10",
          "text": "Acts after the deadline to acknowledge, and clause 10 does not cover late claims"
        },
        "amended": {
          "clauseRef": "10",
          "text": "Acts after the deadline to acknowledge, and clause 10 does not cover late claims"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate S Pay Global account in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to install S Pay Global app",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can install S Pay Global app in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Acts after the deadline to acknowledge, and clause 10 does not cover late claims",
              "kind": "deadline"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "pass",
              "text": "Can activate in the app, as clause 9 allows",
              "kind": "step"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            },
            {
              "label": "Deadline to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Acts after the deadline to acknowledge, and clause 10 does not cover late claims",
              "kind": "deadline"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0007",
      "displayName": "Shanti a/p Nathan",
      "age": 16,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 5001,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Selangor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0008",
      "displayName": "Haziq bin Yusof",
      "age": 22,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4230,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "9",
          "text": "Whether they can use the app is not known, so clause 9 can't be checked"
        },
        "amended": {
          "clauseRef": "9",
          "text": "Whether they can use the app is not known, so clause 9 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate S Pay Global account",
              "clauseRef": "9",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 9 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "pass",
              "text": "On the recipient list that clause 3 relies on",
              "kind": "list"
            },
            {
              "label": "Recipient list",
              "clauseRef": "7",
              "result": "pass",
              "text": "On the recipient list that clause 7 relies on",
              "kind": "list"
            },
            {
              "label": "How to activate",
              "clauseRef": "9",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 9 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0009",
      "displayName": "Mohd Syafiq bin Jamil",
      "age": 16,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 5000,
        "age": 16,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": false,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0010",
      "displayName": "Nadia binti Rahman",
      "age": 22,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5001,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": false,
        "appAccess": "not_usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "after_deadline",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0011",
      "displayName": "Prakash a/l Velu",
      "age": 22,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 5001,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM5,001 is over the RM5,000 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM5,001 is over the RM5,000 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-R2-0012",
      "displayName": "Goh Xin Yi",
      "age": 22,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 5000,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": false,
        "appAccess": "unknown",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Selangor",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        },
        "amended": {
          "clauseRef": "3",
          "text": "Not on the recipient list, and clause 3 allows no appeal"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Category 1 Household – married",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM5,000 is within the RM5,000 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "Recipient list",
              "clauseRef": "3",
              "result": "blocked",
              "text": "Not on the recipient list, and clause 3 allows no appeal",
              "kind": "list"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    }
  ],
  "totals": {
    "original": {
      "eligible": 2,
      "blocked": 11,
      "unclear": 3,
      "notCovered": 7
    },
    "amended": {
      "eligible": 4,
      "blocked": 9,
      "unclear": 2,
      "notCovered": 8
    }
  },
  "districts": [
    "Sarawak",
    "Selangor"
  ]
};
