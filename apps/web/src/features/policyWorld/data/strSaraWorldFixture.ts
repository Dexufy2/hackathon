import type { WorldData } from '../types';

// Local rules-engine replay of @civic/core strSara.pages via strSaraProject.
// Checked against buildWorldData in worldFixtures.test.ts.
export const strSaraWorldData: WorldData = {
  "projectId": "str-sara-local",
  "policyTitle": "STR & SARA (local sample replay)",
  "hasAmendment": false,
  "citizens": [
    {
      "id": "CZ-0001",
      "displayName": "Azlan bin Rahman",
      "age": 55,
      "district": "Johor",
      "traits": {
        "state": "JHR",
        "householdIncome": 1800,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Johor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1,800 meets the RM0 minimum and household income RM1,800 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1,800 meets the RM0 minimum and household income RM1,800 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0002",
      "displayName": "Nicholas anak Sendi",
      "age": 60,
      "district": "Kuala Lumpur",
      "traits": {
        "state": "KUL",
        "householdIncome": 2330,
        "age": 60,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Kuala Lumpur",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Can't use the app and clause 4 allows no other way to Register or update STR records"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Can't use the app and clause 4 allows no other way to Register or update STR records"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,330 meets the RM0 minimum and household income RM2,330 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Can't use the app and clause 4 allows no other way to Register or update STR records",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,330 meets the RM0 minimum and household income RM2,330 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Can't use the app and clause 4 allows no other way to Register or update STR records",
              "kind": "step"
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
      "age": 61,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 2500,
        "age": 61,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,500 meets the RM0 minimum and household income RM2,500 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,500 meets the RM0 minimum and household income RM2,500 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0004",
      "displayName": "Noraini binti Hamid",
      "age": 55,
      "district": "Sabah",
      "traits": {
        "state": "SBH",
        "householdIncome": 0,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Sabah",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        },
        "amended": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0005",
      "displayName": "Edward anak Ladi",
      "age": 60,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 0,
        "age": 60,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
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
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0006",
      "displayName": "Thilaga a/p Perumal",
      "age": 61,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 0,
        "age": 61,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0007",
      "displayName": "Wong Mei Hua",
      "age": 55,
      "district": "Labuan",
      "traits": {
        "state": "LBN",
        "householdIncome": 1,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": false,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Labuan",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0008",
      "displayName": "Ng Kah Wai",
      "age": 60,
      "district": "Sabah",
      "traits": {
        "state": "SBH",
        "householdIncome": 1,
        "age": 60,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Sabah",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0009",
      "displayName": "Hafizah binti Kassim",
      "age": 61,
      "district": "Kuala Lumpur",
      "traits": {
        "state": "KUL",
        "householdIncome": 1,
        "age": 61,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Kuala Lumpur",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        },
        "amended": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0010",
      "displayName": "Haziq bin Salleh",
      "age": 60,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 0,
        "age": 60,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0011",
      "displayName": "Lee Wei Ming",
      "age": 61,
      "district": "Sabah",
      "traits": {
        "state": "SBH",
        "householdIncome": 2100,
        "age": 61,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": false,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Sabah",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,100 meets the RM0 minimum and household income RM2,100 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sabah\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,100 meets the RM0 minimum and household income RM2,100 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0012",
      "displayName": "Kavitha a/p Murugan",
      "age": 55,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 2500,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Sarawak",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Can't use the app and clause 4 allows no other way to Register or update STR records"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Can't use the app and clause 4 allows no other way to Register or update STR records"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,500 meets the RM0 minimum and household income RM2,500 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Can't use the app and clause 4 allows no other way to Register or update STR records",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,500 meets the RM0 minimum and household income RM2,500 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Can't use the app and clause 4 allows no other way to Register or update STR records",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0013",
      "displayName": "Agnes anak Ladi",
      "age": 60,
      "district": "Labuan",
      "traits": {
        "state": "LBN",
        "householdIncome": 2500,
        "age": 60,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Labuan",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,500 meets the RM0 minimum and household income RM2,500 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,500 meets the RM0 minimum and household income RM2,500 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0014",
      "displayName": "Farhana binti Othman",
      "age": 60,
      "district": "Johor",
      "traits": {
        "state": "JHR",
        "householdIncome": 0,
        "age": 60,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Johor",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "blocked",
        "amended": "blocked"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Can't use the app and clause 4 allows no other way to Register or update STR records"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Can't use the app and clause 4 allows no other way to Register or update STR records"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Can't use the app and clause 4 allows no other way to Register or update STR records",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "blocked",
              "text": "Can't use the app and clause 4 allows no other way to Register or update STR records",
              "kind": "step"
            }
          ],
          "outcome": "blocked",
          "benefitRm": 0
        }
      }
    },
    {
      "id": "CZ-0015",
      "displayName": "Goh Xin Yi",
      "age": 55,
      "district": "Kuala Lumpur",
      "traits": {
        "state": "KUL",
        "householdIncome": 0,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Kuala Lumpur",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0016",
      "displayName": "Prakash a/l Velu",
      "age": 61,
      "district": "Labuan",
      "traits": {
        "state": "LBN",
        "householdIncome": 0,
        "age": 61,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Labuan",
        "incomeBand": "at"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        },
        "amended": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Labuan\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM0 meets the RM0 minimum and household income RM0 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0017",
      "displayName": "Nadia binti Rahman",
      "age": 61,
      "district": "Johor",
      "traits": {
        "state": "JHR",
        "householdIncome": 1,
        "age": 61,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Johor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0018",
      "displayName": "Tan Jun Hao",
      "age": 55,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 1,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "not_usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        },
        "amended": {
          "clauseRef": "4",
          "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "They have a helper, but clause 4 doesn't say if a helper may Register or update STR records for them",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0019",
      "displayName": "Kumaran a/l Raju",
      "age": 55,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 1,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Sarawak",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Sarawak\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1 meets the RM0 minimum and household income RM1 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0020",
      "displayName": "Agnes anak Gumis",
      "age": 55,
      "district": "Kuala Lumpur",
      "traits": {
        "state": "KUL",
        "householdIncome": 1870,
        "age": 55,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "unknown",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Kuala Lumpur",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        },
        "amended": {
          "clauseRef": "4",
          "text": "Whether they can use the app is not known, so clause 4 can't be checked"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1,870 meets the RM0 minimum and household income RM1,870 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1,870 meets the RM0 minimum and household income RM1,870 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "unclear",
              "text": "Whether they can use the app is not known, so clause 4 can't be checked",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-tier-1-married-0001",
      "displayName": "Nicholas anak Ladi",
      "age": 22,
      "district": "Johor",
      "traits": {
        "state": "JHR",
        "householdIncome": 1800,
        "age": 22,
        "householdType": "married",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Johor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1,800 meets the RM0 minimum and household income RM1,800 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM1,800 meets the RM0 minimum and household income RM1,800 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-tier-1-parent-0001",
      "displayName": "Albert anak Ngumbang",
      "age": 22,
      "district": "Johor",
      "traits": {
        "state": "JHR",
        "householdIncome": 1800,
        "age": 22,
        "householdType": "single_parent",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Johor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – single parent",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"single parent\" is one of those listed and number of eligible children 1 is over the 0 minimum and household income RM1,800 meets the RM0 minimum and household income RM1,800 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 1 Households – single parent",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"single parent\" is one of those listed and number of eligible children 1 is over the 0 minimum and household income RM1,800 meets the RM0 minimum and household income RM1,800 is within the RM2,500 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-tier-2-married-0004",
      "displayName": "Nur Aina binti Ismail",
      "age": 43,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 2501,
        "age": 43,
        "householdType": "married",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Selangor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 2 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,501 meets the RM2,501 minimum and household income RM2,501 is within the RM5,000 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 2 Households – married",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"married\" is one of those listed and household income RM2,501 meets the RM2,501 minimum and household income RM2,501 is within the RM5,000 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-tier-2-parent-0004",
      "displayName": "Rahimah binti Othman",
      "age": 43,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 2501,
        "age": 43,
        "householdType": "single_parent",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Selangor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 2 Households – single parent",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"single parent\" is one of those listed and number of eligible children 3 is over the 0 minimum and household income RM2,501 meets the RM2,501 minimum and household income RM2,501 is within the RM5,000 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Tier 2 Households – single parent",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"single parent\" is one of those listed and number of eligible children 3 is over the 0 minimum and household income RM2,501 meets the RM2,501 minimum and household income RM2,501 is within the RM5,000 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-senior-0005",
      "displayName": "Shahrul bin Jamil",
      "age": 60,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 5000,
        "age": 60,
        "householdType": "single",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Selangor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "eligible",
        "amended": "eligible"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2"
        }
      },
      "change": "same_helped",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Senior Citizens",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"single\" is one of those listed and age 60 meets the 60 minimum and household income RM5,000 is within the RM5,000 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 600
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Senior Citizens",
              "clauseRef": "2",
              "result": "pass",
              "text": "Household type \"single\" is one of those listed and age 60 meets the 60 minimum and household income RM5,000 is within the RM5,000 limit in clause 2",
              "kind": "category"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "eligible",
          "benefitRm": 600
        }
      }
    },
    {
      "id": "CZ-single-0001",
      "displayName": "Saravanan a/l Perumal",
      "age": 54,
      "district": "Johor",
      "traits": {
        "state": "JHR",
        "householdIncome": 1730,
        "age": 54,
        "householdType": "single",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": true,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Johor",
        "incomeBand": "above"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "The app can't check: Full-time higher education student status"
        },
        "amended": {
          "clauseRef": "2",
          "text": "The app can't check: Full-time higher education student status"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Single Individuals",
              "clauseRef": "2",
              "result": "unclear",
              "text": "The app can't check: Full-time higher education student status",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: Single Individuals – OKU",
              "clauseRef": "2",
              "result": "unclear",
              "text": "The app can't check: OKU registration, Full-time higher education student status",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "2",
              "result": "info",
              "text": "The app assumed they qualify under clause 2 to test the later steps, because it can't check: Full-time higher education student status, OKU registration",
              "kind": "assumed",
              "check": "not_checkable"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Malaysian citizens residing in Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Citizenship \"Malaysian citizen\" is one of those listed and their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: Single Individuals",
              "clauseRef": "2",
              "result": "unclear",
              "text": "The app can't check: Full-time higher education student status",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: Single Individuals – OKU",
              "clauseRef": "2",
              "result": "unclear",
              "text": "The app can't check: OKU registration, Full-time higher education student status",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "2",
              "result": "info",
              "text": "The app assumed they qualify under clause 2 to test the later steps, because it can't check: Full-time higher education student status, OKU registration",
              "kind": "assumed",
              "check": "not_checkable"
            },
            {
              "label": "How to Register or update STR records",
              "clauseRef": "4",
              "result": "pass",
              "text": "Can Register or update STR records in the app, as clause 4 allows",
              "kind": "step"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    }
  ],
  "totals": {
    "original": {
      "eligible": 12,
      "blocked": 3,
      "unclear": 11,
      "notCovered": 0
    },
    "amended": {
      "eligible": 12,
      "blocked": 3,
      "unclear": 11,
      "notCovered": 0
    }
  },
  "districts": [
    "Johor",
    "Kuala Lumpur",
    "Labuan",
    "Sabah",
    "Sarawak",
    "Selangor"
  ]
};
