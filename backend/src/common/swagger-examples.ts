// Example responses for the Swagger docs, captured from the seeded demo data (lists trimmed to 1-2 items).
// Regenerate by calling the API on a freshly seeded database; nothing in the app depends on these values.
export const RESPONSE_EXAMPLES: Record<string, unknown> = {
  "POST /api/auth/login": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.…",
    "user": {
      "id": 4,
      "username": "staff",
      "fullName": "มาลี ใจดี",
      "role": "STAFF"
    }
  },
  "GET /api/patients": {
    "items": [
      {
        "id": 10,
        "hn": "HN000010",
        "firstName": "ชนิดา",
        "lastName": "พรหมมา",
        "nickname": "ดา",
        "birthDate": "2000-02-14T00:00:00.000Z",
        "gender": "F",
        "phone": "0618889900",
        "email": null,
        "address": null,
        "drugAllergies": null,
        "medicalNotes": null,
        "createdAt": "2026-11-29T11:20:42.878Z",
        "updatedAt": "2026-11-29T11:20:42.878Z",
        "plans": []
      },
      {
        "id": 9,
        "hn": "HN000009",
        "firstName": "กิตติพัฒน์",
        "lastName": "เรืองศรี",
        "nickname": "กิต",
        "birthDate": "2009-08-25T00:00:00.000Z",
        "gender": "M",
        "phone": "0873334455",
        "email": null,
        "address": null,
        "drugAllergies": null,
        "medicalNotes": null,
        "createdAt": "2026-11-29T11:20:42.876Z",
        "updatedAt": "2026-11-29T11:20:42.876Z",
        "plans": []
      }
    ],
    "total": 10,
    "page": 1,
    "pageSize": 2
  },
  "GET /api/patients/{id}": {
    "id": 2,
    "hn": "HN000002",
    "firstName": "ธนกร",
    "lastName": "ศรีสวัสดิ์",
    "nickname": "ต้น",
    "birthDate": "2008-07-15T00:00:00.000Z",
    "gender": "M",
    "phone": "0891112233",
    "email": null,
    "address": null,
    "drugAllergies": null,
    "medicalNotes": null,
    "createdAt": "2026-11-29T11:20:42.862Z",
    "updatedAt": "2026-11-29T11:20:42.862Z"
  },
  "GET /api/appointments/conflicts": {
    "dentist": [],
    "patient": []
  },
  "POST /api/treatment-plans/preview": {
    "downPayment": 5000,
    "financed": 40000,
    "perInstallment": 2222,
    "lastInstallment": 2226,
    "firstDueDate": "2027-01-01",
    "lastDueDate": "2028-06-01",
    "schedule": [
      {
        "seq": 0,
        "dueDate": "2026-12-01",
        "amount": 5000
      },
      {
        "seq": 1,
        "dueDate": "2027-01-01",
        "amount": 2222
      },
      {
        "seq": 2,
        "dueDate": "2027-02-01",
        "amount": 2222
      }
    ]
  },
  "GET /api/treatment-plans": [
    {
      "id": 7,
      "patientId": 7,
      "dentistId": 2,
      "type": "METAL",
      "title": "ฟันเกบน",
      "totalPrice": 42000,
      "downPayment": 6000,
      "installmentCount": 18,
      "startDate": "2026-11-30",
      "estimatedMonths": 20,
      "status": "IN_TREATMENT",
      "note": null,
      "createdAt": "2026-11-29T11:20:43.317Z",
      "updatedAt": "2026-11-29T11:20:43.317Z",
      "patient": {
        "id": 7,
        "hn": "HN000007",
        "firstName": "ภูมิ",
        "lastName": "ใจกล้า",
        "nickname": null,
        "phone": "0819990011"
      },
      "dentist": {
        "id": 2,
        "fullName": "ทพ. สมชาย รักฟัน"
      },
      "progress": {
        "paid": 0,
        "outstanding": 42000,
        "overdueAmount": 0,
        "overdueCount": 0,
        "nextDue": {
          "dueDate": "2026-11-30",
          "amount": 6000
        },
        "paidInstallments": 0
      }
    }
  ],
  "GET /api/billing/patients/{patientId}": {
    "patient": {
      "id": 2,
      "hn": "HN000002",
      "firstName": "ธนกร",
      "lastName": "ศรีสวัสดิ์",
      "nickname": "ต้น",
      "phone": "0891112233"
    },
    "summary": {
      "billed": 120000,
      "paid": 28332,
      "outstanding": 91668,
      "overdueAmount": 8332,
      "overdueCount": 2,
      "nextDue": {
        "dueDate": "2026-11-29",
        "amount": 4166
      }
    },
    "plans": [
      {
        "id": 2,
        "type": "CLEAR",
        "title": "Invisalign ฟันห่าง",
        "status": "IN_TREATMENT",
        "totalPrice": 120000,
        "installmentCount": 24,
        "installments": [
          {
            "id": 20,
            "seq": 0,
            "dueDate": "2026-06-29",
            "amount": 20000,
            "paid": 20000,
            "outstanding": 0,
            "state": "PAID"
          },
          {
            "id": 21,
            "seq": 1,
            "dueDate": "2026-07-29",
            "amount": 4166,
            "paid": 4166,
            "outstanding": 0,
            "state": "PAID"
          }
        ]
      }
    ],
    "charges": [],
    "payments": [
      {
        "id": 11,
        "receiptNo": "RC6908-00002",
        "paidAt": "2026-08-29T04:30:00.000Z",
        "amount": 4166,
        "method": "CARD",
        "receivedBy": "มาลี ใจดี",
        "items": [
          {
            "label": "งวดที่ 2/24",
            "amount": 4166
          }
        ]
      },
      {
        "id": 10,
        "receiptNo": "RC6907-00002",
        "paidAt": "2026-07-29T04:30:00.000Z",
        "amount": 4166,
        "method": "CARD",
        "receivedBy": "มาลี ใจดี",
        "items": [
          {
            "label": "งวดที่ 1/24",
            "amount": 4166
          }
        ]
      }
    ]
  },
  "GET /api/billing/overdue": [
    {
      "installmentId": 23,
      "seq": 3,
      "installmentCount": 24,
      "planId": 2,
      "planType": "CLEAR",
      "patient": {
        "id": 2,
        "hn": "HN000002",
        "firstName": "ธนกร",
        "lastName": "ศรีสวัสดิ์",
        "nickname": "ต้น",
        "phone": "0891112233"
      },
      "dueDate": "2026-09-29",
      "daysOverdue": 61,
      "outstanding": 4166
    },
    {
      "installmentId": 82,
      "seq": 2,
      "installmentCount": 20,
      "planId": 6,
      "planType": "CLEAR",
      "patient": {
        "id": 6,
        "hn": "HN000006",
        "firstName": "ปวีณา",
        "lastName": "ทองดี",
        "nickname": "มิ้นท์",
        "phone": "0956667788"
      },
      "dueDate": "2026-09-29",
      "daysOverdue": 61,
      "outstanding": 4000
    }
  ],
  "GET /api/payments": [
    {
      "id": 11,
      "receiptNo": "RC6908-00002",
      "patientId": 2,
      "amount": 4166,
      "method": "CARD",
      "paidAt": "2026-08-29T04:30:00.000Z",
      "note": null,
      "receivedById": 4,
      "createdAt": "2026-11-29T11:20:43.079Z",
      "patient": {
        "id": 2,
        "hn": "HN000002",
        "firstName": "ธนกร",
        "lastName": "ศรีสวัสดิ์",
        "nickname": "ต้น",
        "phone": "0891112233"
      },
      "receivedBy": {
        "fullName": "มาลี ใจดี"
      }
    }
  ],
  "GET /api/payments/{id}/receipt": {
    "id": 11,
    "clinic": {
      "name": "OrthoCare คลินิกทันตกรรมจัดฟัน",
      "address": "123 ถนนสุขุมวิท แขวงคลองเตย เขตคลองเตย กรุงเทพฯ 10110",
      "phone": "02-123-4567",
      "taxId": "0105500000000"
    },
    "receiptNo": "RC6908-00002",
    "paidAt": "2026-08-29T04:30:00.000Z",
    "patient": {
      "id": 2,
      "hn": "HN000002",
      "firstName": "ธนกร",
      "lastName": "ศรีสวัสดิ์",
      "nickname": "ต้น",
      "phone": "0891112233",
      "address": null
    },
    "method": "CARD",
    "methodLabel": "บัตรเครดิต/เดบิต",
    "receivedBy": "มาลี ใจดี",
    "note": null,
    "items": [
      {
        "description": "ค่างวดที่ 2/24 จัดฟันแบบใส",
        "dueDate": "2026-08-29",
        "amount": 4166
      }
    ],
    "total": 4166,
    "outstandingAfter": 91668
  },
  "GET /api/dashboard": {
    "today": "2026-11-29",
    "appointments": {
      "counts": {
        "total": 0,
        "pending": 0,
        "confirmed": 0,
        "arrived": 0,
        "noShow": 0
      },
      "items": []
    },
    "activePatients": 7,
    "noShows": {
      "last30Days": 5,
      "recent": [
        {
          "id": 41,
          "patientId": 1,
          "dentistId": 3,
          "startAt": "2026-11-28T08:30:00.000Z",
          "endAt": "2026-11-28T09:00:00.000Z",
          "status": "NO_SHOW",
          "reason": "พิมพ์ปากทำรีเทนเนอร์",
          "note": null,
          "cancelReason": null,
          "createdById": 4,
          "createdAt": "2026-11-29T11:20:42.933Z",
          "updatedAt": "2026-11-29T11:20:42.933Z",
          "patient": {
            "id": 1,
            "hn": "HN000001",
            "firstName": "สมศรี",
            "lastName": "มีสุข",
            "nickname": "ศรี",
            "phone": "0812345678"
          },
          "dentist": {
            "id": 3,
            "fullName": "ทพญ. สุดา ยิ้มสวย"
          }
        },
        {
          "id": 32,
          "patientId": 2,
          "dentistId": 3,
          "startAt": "2026-11-27T06:00:00.000Z",
          "endAt": "2026-11-27T07:00:00.000Z",
          "status": "NO_SHOW",
          "reason": "เปลี่ยนยางดึงฟัน",
          "note": null,
          "cancelReason": null,
          "createdById": 4,
          "createdAt": "2026-11-29T11:20:42.923Z",
          "updatedAt": "2026-11-29T11:20:42.923Z",
          "patient": {
            "id": 2,
            "hn": "HN000002",
            "firstName": "ธนกร",
            "lastName": "ศรีสวัสดิ์",
            "nickname": "ต้น",
            "phone": "0891112233"
          },
          "dentist": {
            "id": 3,
            "fullName": "ทพญ. สุดา ยิ้มสวย"
          }
        }
      ]
    },
    "finance": {
      "revenue": {
        "thisMonth": 7100,
        "lastMonth": 8222,
        "today": 0,
        "paymentsToday": 0,
        "months": [
          {
            "month": "2026-06",
            "total": 27238
          },
          {
            "month": "2026-07",
            "total": 26404
          }
        ]
      },
      "outstanding": 264114,
      "overdue": 18832,
      "overduePatients": 3
    }
  },
  "GET /api/treatment-plans/{id}": {
    "id": 7,
    "patientId": 7,
    "dentistId": 2,
    "type": "METAL",
    "title": "ฟันเกบน",
    "totalPrice": 42000,
    "downPayment": 6000,
    "installmentCount": 18,
    "startDate": "2026-11-30",
    "estimatedMonths": 20,
    "status": "IN_TREATMENT",
    "note": null,
    "createdAt": "2026-11-29T11:20:43.317Z",
    "updatedAt": "2026-11-29T11:20:43.317Z",
    "patient": {
      "id": 7,
      "hn": "HN000007",
      "firstName": "ภูมิ",
      "lastName": "ใจกล้า",
      "nickname": null,
      "phone": "0819990011"
    },
    "dentist": {
      "id": 2,
      "fullName": "ทพ. สมชาย รักฟัน"
    },
    "progress": {
      "paid": 0,
      "outstanding": 42000,
      "overdueAmount": 0,
      "overdueCount": 0,
      "nextDue": {
        "dueDate": "2026-11-30",
        "amount": 6000
      },
      "paidInstallments": 0
    },
    "installments": [
      {
        "id": 101,
        "seq": 0,
        "dueDate": "2026-11-30",
        "amount": 6000,
        "paid": 0,
        "outstanding": 6000,
        "state": "UPCOMING"
      },
      {
        "id": 102,
        "seq": 1,
        "dueDate": "2026-12-30",
        "amount": 2000,
        "paid": 0,
        "outstanding": 2000,
        "state": "UPCOMING"
      },
      {
        "id": 103,
        "seq": 2,
        "dueDate": "2027-01-30",
        "amount": 2000,
        "paid": 0,
        "outstanding": 2000,
        "state": "UPCOMING"
      }
    ]
  },
  "POST /api/users": { "id": 5, "username": "dentist3", "fullName": "ทพ. วิชัย ฟันดี", "role": "DENTIST", "isActive": true, "createdAt": "2026-11-29T10:00:00.000Z", "updatedAt": "2026-11-29T10:00:00.000Z" },
  "PATCH /api/users/{id}": { "id": 5, "username": "dentist3", "fullName": "ทพ. วิชัย ฟันดี", "role": "DENTIST", "isActive": false, "createdAt": "2026-11-29T10:00:00.000Z", "updatedAt": "2026-11-29T11:00:00.000Z" },
  "POST /api/charges": { "id": 12, "patientId": 2, "planId": 2, "description": "ถอนฟัน", "amount": 800, "paidAmount": 0, "chargeDate": "2026-11-29", "createdById": 4, "createdAt": "2026-11-29T10:00:00.000Z" }
};
