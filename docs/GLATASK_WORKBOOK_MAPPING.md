# GlaTask workbook identity review

Prepared 2026-12-07 from `C:\Users\anwes\Downloads\GLASAFE_TECH WORK (1).xlsx` (TEAM sheet), then reconciled with read-only Supabase lookups on 2026-12-09. The tables below map workbook identities to accounts and document the active membership records already present in the configured project. This update did not change any live account, role, or membership.

## Identity contract verified in code

`backend/services/authCore.js` signs and reloads sessions by `employee_users.id`; `requireAuth` in `backend/server.js` reloads `decoded.id` from that same table and exposes the row ID as `req.user.id`. GlaTask can therefore use `employee_users.id` directly. No separate Supabase Auth UUID mapping is used by the current application session flow.

## Workbook row mapping

| Workbook manager | Source division/team | Workbook employee | Existing account match | Mapping status |
|---|---|---|---|---|
| Subhadeep | DESIGN TEAM | ISHITA | Ishita Chakraborty (`b1ac8bdd-c081-4102-937d-702dd5c360c0`) | active account; active Performance membership verified and included in seed |
| Subhadeep | DESIGN TEAM | MEGHA | Megha Paul (`ac15b3cb-3872-4fd5-8008-662541d0ca73`) | active account; active Performance membership verified and included in seed |
| Subhadeep | DESIGN TEAM | Soumyadip Kar | Soumyadip kar (`6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d`) | active account; active Performance membership verified and included in seed |
| Subhadeep | CONTENT | ARUNIMA | Arunima Adhikary (`c83aaacf-2fed-42d6-93a6-d471b25db7d8`) | unique active first-name match; included in prepared seed |
| Subhadeep | CONTENT | PRAGNA | — | unresolved: no account found |
| Subhadeep | CONTENT | TRISHITA | Trishita nandi (`d3a503f3-d258-40a7-bd10-a2317fd540c1`) | unique active first-name match; included in prepared seed as both member and manager |
| Subhadeep | CONTENT | YASHVI | Yashvi Baid (`81a42bae-2f53-48f1-b56f-a86958322ee8`) | unique active first-name match; included in prepared seed |
| Subhadeep | INFLUENCER/UGC | ANJALI | Anjali Dash (`6b459695-2df0-4271-b8d7-61de68550860`) | unique active first-name match; included in prepared seed |
| Subhadeep | INFLUENCER/UGC | UTSAV | — | unresolved: no account found |
| Trishita | DESIGN TEAM | ISHITA | Ishita Chakraborty (`b1ac8bdd-c081-4102-937d-702dd5c360c0`) | active account; active Socials membership verified and included in seed |
| Trishita | DESIGN TEAM | MEGHA | Megha Paul (`ac15b3cb-3872-4fd5-8008-662541d0ca73`) | active account; active Socials membership verified and included in seed |
| Trishita | DESIGN TEAM | Soumyadip Kar | Soumyadip kar (`6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d`) | active account; active Socials membership verified and included in seed |
| Trishita | INFLUENCER/UGC | ANJALI | Anjali Dash (`6b459695-2df0-4271-b8d7-61de68550860`) | unique active first-name match; included in prepared seed |
| Trishita | INFLUENCER/UGC | UTSAV | — | unresolved: no account found |
| Trishita | SOCIALS | YASHVI | Yashvi Baid (`81a42bae-2f53-48f1-b56f-a86958322ee8`) | unique active first-name match; included in prepared seed |
| Trishita | SOCIALS | HEMAGI | Hemangi Thakkar (`df1ec7d7-0867-4afb-86b8-f2d5bd3bccf2`) | spelling differs; active Socials membership is present in the configured project and included in seed |
| Trishita | SOCIALS | HAZEL | Hazel Augustine (`0c5b29ac-cce6-45cf-8252-2cf3962f32f1`) | unique active first-name match; included in prepared seed |
| Trishita | SOCIALS | VIDEO EDITOR | — | role placeholder, not a person; unresolved |
| Abhishek | DESIGN TEAM | ISHITA | Ishita Chakraborty (`b1ac8bdd-c081-4102-937d-702dd5c360c0`) | active E-Commerce membership verified and included in seed |
| Abhishek | DESIGN TEAM | MEGHA | Megha Paul (`ac15b3cb-3872-4fd5-8008-662541d0ca73`) | active E-Commerce membership verified and included in seed |
| Abhishek | DESIGN TEAM | Soumyadip Kar | Soumyadip kar (`6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d`) | active E-Commerce membership verified and included in seed |
| Abhishek | CONTENT | PRAGNA | — | unresolved: no account found |
| Abhishek | CONTENT | YASHVI | Yashvi Baid (`81a42bae-2f53-48f1-b56f-a86958322ee8`) | active E-Commerce membership verified and included in seed |
| Abhishek | OPERATIONS | SUJIT | Sujit Mahanta (`23e2a282-8b64-4703-8c8e-89d11e9d6f6c`) | active E-Commerce membership verified and included in seed |
| Shweta (source spelling) | OPERATIONS | SUJIT | Sujit Mahanta (`23e2a282-8b64-4703-8c8e-89d11e9d6f6c`) | confirmed relationship; included as Operations |
| Shweta (source spelling) | OPERATIONS | ANAL | Anal Kanti Roy (`dca7ecf1-9195-4bb4-a0a6-832279d3b479`) | confirmed relationship; included as Operations |
| Shweta (source spelling) | OPERATIONS | ARJO | Arjo Dey (`9e3dec02-da52-4fd7-b9da-55de71c904c2`) | confirmed relationship; included as Operations |
| Shweta (source spelling) | OPERATIONS | RIMI | Rimi Banerjee (`064f6102-ac64-4e0d-9c32-aacc36c2afa0`) | confirmed relationship; included as Operations |
| Shweta (source spelling) | OPERATIONS | SAPTARISHI | Saptarishi Dutta (`497eff0a-7a7c-49f4-a30e-d9ad4e3bc788`) | confirmed relationship; included as Operations |
| Shweta (source spelling) | OPERATIONS | ARPAN | Arpan Ghosh (`448de71c-418c-4410-bbec-4de13176a2d6`) | confirmed relationship; included as Operations |
| Shweta (source spelling) | OPERATIONS | JASDEEP | Jasdeep Singh (`3e94f2cb-eb17-43c1-8f3b-a6192c9e6646`) | confirmed relationship; included as Operations |
| Shweta | DESIGN TEAM | ISHITA | Ishita Chakraborty (`b1ac8bdd-c081-4102-937d-702dd5c360c0`) | active Operations membership verified and included in seed |
| Shweta | DESIGN TEAM | MEGHA | Megha Paul (`ac15b3cb-3872-4fd5-8008-662541d0ca73`) | active Operations membership verified and included in seed |
| Shweta | DESIGN TEAM | Soumyadip Kar | Soumyadip kar (`6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d`) | active Operations membership verified and included in seed |
| Technology links (explicit instruction) | TECH | ABHRADEEP | Abhradeep Roy (`b8a8341d-f84f-4893-9ce8-95219ee6f8ce`) | unique active first-name match; included in prepared seed; global ADMIN does not grant GlaTask admin |
| Technology links (explicit instruction) | TECH | ANWESH | Anwesh Sarkar (`6fe0cf78-e265-476f-94de-e50061c66d63`) | unique active first-name match; included in prepared seed; global ADMIN does not grant GlaTask admin |

## Manager and administrator accounts

| Source identity | Existing account | Review |
|---|---|---|
| Subhadeep | Subhadeep Chakraborty (`496c29e7-5879-4da1-bc32-be3eea772ff6`) | unique active first-name match; manager role/category seed prepared |
| Trishita | Trishita nandi (`d3a503f3-d258-40a7-bd10-a2317fd540c1`) | unique active first-name match; manager role/category seed prepared |
| Abhishek | Abhishek Bania (`38149885-07f6-445e-a2bc-9f8dac5749f8`, `abhishekbania30@gmail.com`) | active employee account (`NON_ADMIN`); active GlaTask MANAGER with E-Commerce category; all five active workbook memberships rechecked on 2026-12-09 |
| Shweta | Sweta Thapa (`7477e25a-9724-4fa0-9498-891204d2e064`) | mapped per the goal specification confirmation; seven active Operations links have exact account matches |
| Anshul Choukhany | Anshul Choukany (`7c78167a-0f1d-493a-abdc-d103eacfbb2d`, `anshul@glasafe.com`) | email and current global ADMIN role identify the existing account; use task display alias `Anshul Choukhany` |

## Import status

The original workbook has 34 manager/person relationship rows plus two explicit Technology links. A read-only check on 2026-12-09 found 31 active configured-project memberships: 29 manager/person links and the two explicit Technology links. The prepared seed now represents those 31 links and the four manager roles/categories. Pragna and Utsav have no employee accounts (four workbook relationships remain unlinked); VIDEO EDITOR is a role placeholder. Hemagi is linked to Hemangi Thakkar in the live roster. The confirmed category policy is Subhadeep -> Performance, Abhishek -> E-Commerce, Trishita -> Socials, Shweta -> Operations (including Design), and Technology only on the explicit Abhradeep/Anwesh links.
