import type { WorldData } from '../types';

// Local rules-engine replay of @civic/core budiMadani.pages via budiMadaniProject.
// Checked against buildWorldData in worldFixtures.test.ts.
export const budiMadaniWorldData: WorldData = {
  "projectId": "budi-madani-local",
  "policyTitle": "BUDI MADANI (local sample replay)",
  "hasAmendment": false,
  "citizens": [
    {
      "id": "CZ-0001",
      "displayName": "Azlan bin Rahman",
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
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Johor"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        },
        "amended": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0002",
      "displayName": "Nicholas anak Sendi",
      "age": 29,
      "district": "Kuala Lumpur",
      "traits": {
        "state": "KUL",
        "householdIncome": 2330,
        "age": 29,
        "householdType": "single_parent",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Kuala Lumpur"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        },
        "amended": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0003",
      "displayName": "Goh Jun Hao",
      "age": 36,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 2860,
        "age": 36,
        "householdType": "widowed",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Selangor"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        },
        "amended": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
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
      "age": 43,
      "district": "Sabah",
      "traits": {
        "state": "SBH",
        "householdIncome": 3390,
        "age": 43,
        "householdType": "divorced",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Sabah"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Their state \"Sabah\" is not one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Their state \"Sabah\" is not one of those listed in clause 2"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sabah\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sabah\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0005",
      "displayName": "Edward anak Ladi",
      "age": 50,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 3920,
        "age": 50,
        "householdType": "single",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Sarawak"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Their state \"Sarawak\" is not one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Their state \"Sarawak\" is not one of those listed in clause 2"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sarawak\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sarawak\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0006",
      "displayName": "Thilaga a/p Perumal",
      "age": 57,
      "district": "Labuan",
      "traits": {
        "state": "LBN",
        "householdIncome": 4450,
        "age": 57,
        "householdType": "married",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": true,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Labuan"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Their state \"Labuan\" is not one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Their state \"Labuan\" is not one of those listed in clause 2"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Labuan\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Labuan\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0007",
      "displayName": "Wong Mei Hua",
      "age": 64,
      "district": "Johor",
      "traits": {
        "state": "JHR",
        "householdIncome": 4980,
        "age": 64,
        "householdType": "single_parent",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Johor"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        },
        "amended": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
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
      "age": 26,
      "district": "Kuala Lumpur",
      "traits": {
        "state": "KUL",
        "householdIncome": 5510,
        "age": 26,
        "householdType": "widowed",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Kuala Lumpur"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        },
        "amended": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Kuala Lumpur\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0009",
      "displayName": "Hafizah binti Kassim",
      "age": 33,
      "district": "Selangor",
      "traits": {
        "state": "SGR",
        "householdIncome": 6040,
        "age": 33,
        "householdType": "divorced",
        "eligibleChildren": 0,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Selangor"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        },
        "amended": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Selangor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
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
      "age": 40,
      "district": "Sabah",
      "traits": {
        "state": "SBH",
        "householdIncome": 6570,
        "age": 40,
        "householdType": "single",
        "eligibleChildren": 1,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Sabah"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Their state \"Sabah\" is not one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Their state \"Sabah\" is not one of those listed in clause 2"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sabah\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sabah\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0011",
      "displayName": "Lee Wei Ming",
      "age": 47,
      "district": "Sarawak",
      "traits": {
        "state": "SWK",
        "householdIncome": 2100,
        "age": 47,
        "householdType": "married",
        "eligibleChildren": 2,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Sarawak"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Their state \"Sarawak\" is not one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Their state \"Sarawak\" is not one of those listed in clause 2"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sarawak\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Sarawak\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-0012",
      "displayName": "Kavitha a/p Murugan",
      "age": 54,
      "district": "Labuan",
      "traits": {
        "state": "LBN",
        "householdIncome": 2630,
        "age": 54,
        "householdType": "single_parent",
        "eligibleChildren": 3,
        "onRecipientList": true,
        "appAccess": "usable",
        "counterReachable": false,
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "female",
        "stateName": "Labuan"
      },
      "outcome": {
        "original": "not_covered",
        "amended": "not_covered"
      },
      "reason": {
        "original": {
          "clauseRef": "2",
          "text": "Their state \"Labuan\" is not one of those listed in clause 2"
        },
        "amended": {
          "clauseRef": "2",
          "text": "Their state \"Labuan\" is not one of those listed in clause 2"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Labuan\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "blocked",
              "text": "Their state \"Labuan\" is not one of those listed in clause 2",
              "kind": "required"
            }
          ],
          "outcome": "not_covered",
          "benefitRm": null
        }
      }
    },
    {
      "id": "CZ-individu-0001",
      "displayName": "Wong Wei Ming",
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
        "hasHelper": false,
        "actsOnDay": "in_window",
        "citizenship": "citizen",
        "gender": "male",
        "stateName": "Johor"
      },
      "outcome": {
        "original": "unclear",
        "amended": "unclear"
      },
      "reason": {
        "original": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        },
        "amended": {
          "clauseRef": "3",
          "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder"
        }
      },
      "change": "same_blocked",
      "journey": {
        "original": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
            }
          ],
          "outcome": "unclear",
          "benefitRm": null
        },
        "amended": {
          "steps": [
            {
              "label": "Who is covered: Peninsular Malaysia",
              "clauseRef": "2",
              "result": "pass",
              "text": "Their state \"Johor\" is one of those listed in clause 2",
              "kind": "required"
            },
            {
              "label": "Who is covered: BUDI Individu / BUDI Diesel",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder",
              "kind": "category",
              "check": "not_checkable"
            },
            {
              "label": "Who is covered: BUDI Agri-Komoditi",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Small-scale agricultural activity, Agricultural or commodity ministry registration",
              "kind": "category"
            },
            {
              "label": "Who is covered: SKDS 1.0 & SKDS 2.0",
              "clauseRef": "3",
              "result": "unclear",
              "text": "The app can't check: Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "category"
            },
            {
              "label": "Assumed to qualify",
              "clauseRef": "3",
              "result": "info",
              "text": "The app assumed they qualify under clause 3 to test the later steps, because it can't check: Private diesel vehicle ownership, JPJ registration and active road tax, Vehicle class and registration holder, Small-scale agricultural activity, Agricultural or commodity ministry registration, Eligible commercial vehicle, KPDN MySubsidi approval",
              "kind": "assumed",
              "check": "not_checkable"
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
      "eligible": 0,
      "blocked": 0,
      "unclear": 7,
      "notCovered": 6
    },
    "amended": {
      "eligible": 0,
      "blocked": 0,
      "unclear": 7,
      "notCovered": 6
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
