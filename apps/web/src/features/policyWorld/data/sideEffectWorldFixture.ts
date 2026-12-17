import type { WorldData } from '../types';

// A small world with a side effect, built by buildWorldData from sideEffectProject() in worldTestProjects.ts: clause 10
// moves from the app (original) to a counter (amended), so H2 is newly helped and H7 is newly blocked. For quests and
// e2e that need someone the amendment hurts. skasWorldFixture.test.ts fails when it drifts from the builder.

export const sideEffectWorldData: WorldData = {
  "projectId": "p-side-effect",
  "policyTitle": "Counter-only acknowledgement (test policy)",
  "hasAmendment": true,
  "citizens": [
    {
      "id": "H1",
      "displayName": "Jenny anak Ladi",
      "age": null,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4669,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "onRecipientList": true,
        "actsOnDay": "in_window",
        "gender": "female",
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
          "text": "Household income RM4,669 is under the RM4,670 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM4,669 is under the RM4,670 limit in clause 4"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM4,669 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM4,669 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge at a counter, as clause 10 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        }
      }
    },
    {
      "id": "H2",
      "displayName": "Teo Boon Seng",
      "age": null,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 3900,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": false,
        "onRecipientList": true,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "blocked",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "10",
          "text": "Can't use the app and clause 10 allows no other way to acknowledge"
        },
        "amended": {
          "clauseRef": "10",
          "text": "Can acknowledge at a counter, as clause 10 allows"
        }
      },
      "change": "newly_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM3,900 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Can't use the app and clause 10 allows no other way to acknowledge",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM3,900 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge at a counter, as clause 10 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        }
      }
    },
    {
      "id": "H3",
      "displayName": "Hafizah binti Jamil",
      "age": null,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 3100,
        "appAccess": "not_usable",
        "counterReachable": false,
        "hasHelper": false,
        "onRecipientList": true,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "10",
          "text": "Can't use the app and clause 10 allows no other way to acknowledge"
        },
        "amended": {
          "clauseRef": "10",
          "text": "Can't reach a counter and clause 10 allows no other way to acknowledge"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM3,100 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Can't use the app and clause 10 allows no other way to acknowledge",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM3,100 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Can't reach a counter and clause 10 allows no other way to acknowledge",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "H4",
      "displayName": "Mohd Syafiq bin Yusof",
      "age": null,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4200,
        "appAccess": "unknown",
        "counterReachable": false,
        "hasHelper": false,
        "onRecipientList": true,
        "actsOnDay": "in_window",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "unclear",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "10",
          "text": "Whether they can use the app is not known, so clause 10 can't be checked"
        },
        "amended": {
          "clauseRef": "10",
          "text": "Can't reach a counter and clause 10 allows no other way to acknowledge"
        }
      },
      "change": "changed_other",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM4,200 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 10 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM4,200 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Can't reach a counter and clause 10 allows no other way to acknowledge",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "H5",
      "displayName": "Malini a/p Sinnasamy",
      "age": null,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4670,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "onRecipientList": true,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Household income RM4,670 is not under the RM4,670 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM4,670 is not under the RM4,670 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM4,670 is not under the RM4,670 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM4,670 is not under the RM4,670 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "H6",
      "displayName": "Ng Pei Wen",
      "age": null,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4671,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": false,
        "onRecipientList": true,
        "actsOnDay": "in_window",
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
          "text": "Household income RM4,671 is not under the RM4,670 limit in clause 4"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Household income RM4,671 is not under the RM4,670 limit in clause 4"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM4,671 is not under the RM4,670 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Household income RM4,671 is not under the RM4,670 limit in clause 4",
              "kind": "category"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "H7",
      "displayName": "Nur Aina binti Kassim",
      "age": null,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 4000,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "onRecipientList": true,
        "actsOnDay": "in_window",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "below"
      },
      "outcome": {
        "original": "eligible",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "10",
          "text": "Can acknowledge in the app, as clause 10 allows"
        },
        "amended": {
          "clauseRef": "10",
          "text": "Can't reach a counter and clause 10 allows no other way to acknowledge"
        }
      },
      "change": "newly_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM4,000 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "pass",
              "text": "Can acknowledge in the app, as clause 10 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 1100
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Household",
              "clauseRef": "4",
              "result": "pass",
              "text": "Household income RM4,000 is under the RM4,670 limit in clause 4",
              "kind": "category"
            },
            {
              "label": "How to acknowledge",
              "clauseRef": "10",
              "result": "blocked",
              "text": "Can't reach a counter and clause 10 allows no other way to acknowledge",
              "kind": "step"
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
      "blocked": 2,
      "unclear": 1,
      "notCovered": 2
    },
    "amended": {
      "eligible": 2,
      "blocked": 3,
      "unclear": 0,
      "notCovered": 2
    }
  },
  "districts": [
    "Sarawak"
  ]
};
