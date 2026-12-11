# Shop-Hub Codebase Explainer

> **Status marker:** `46 / 46 questions answered`
>
> **Next batch:** Documentation complete; final review/polish only.
>
> **Last updated:** 2026-12-12

This folder is the working index for a question-by-question explanation of the Shop-Hub
codebase. The original request is preserved verbatim at the bottom of this file. The tracker below
is the source of truth for what has been answered and what remains.

## Working rules

- Answer a small batch at a time; do not brute-force the whole repository in one pass.
- Read the actual files for each batch before writing the answer.
- Reference concrete folders, files, functions, middleware, migrations, and routes.
- Explain how pieces connect at runtime, not just what each file contains.
- Use Mermaid diagrams when a flow or dependency graph is genuinely clearer than prose; do not force
  diagrams into simple answers.
- Separate observed behavior from tradeoffs and possible improvements.
- Do not invent behavior or defend a weak design decision. If something is inconsistent, say so.
- Keep this tracker current after each batch.
- At the end, add end-to-end flows for orders, money, authentication, and email/queue delivery.

## Progress tracker

Legend: `pending` = not started, `in_progress` = being investigated/written, `done` = answered.

| Question | Topic                                                           | Batch | Status | Answer file                  |
| -------- | --------------------------------------------------------------- | ----- | ------ | ---------------------------- |
| Q1       | Backend `config` folder and what it does                        | 1     | done   | `01-backend-foundations.md`  |
| Q2       | Why `src/infra/` exists instead of putting everything in config | 1     | done   | `01-backend-foundations.md`  |
| Q3       | Middleware, `requestId.js`, and related concerns                | 1     | done   | `01-backend-foundations.md`  |
| Q4       | First-party analytics and how visitor/page-view tracking works  | 1     | done   | `01-backend-foundations.md`  |
| Q5       | Admin module layout, routes, services, and things to know       | 1     | done   | `01-backend-foundations.md`  |
| Q6       | Auth action tokens, refresh tokens, and the full auth flow      | 1     | done   | `01-backend-foundations.md`  |
| Q7       | Cart presenter, cookie folder, and cart internals               | 2     | done   | `02-backend-commerce.md`     |
| Q8       | Catalog presenter and catalog folder structure                  | 2     | done   | `02-backend-commerce.md`     |
| Q9       | Email templates, worker, queue, and token expiry config         | 2     | done   | `02-backend-commerce.md`     |
| Q10      | Homepage module and storefront configuration                    | 2     | done   | `02-backend-commerce.md`     |
| Q11      | Orders, stock reservation, freezing, and status stages          | 3     | done   | `02-backend-commerce.md`     |
| Q12      | Payments end to end: SQL, Razorpay, webhooks, Angular           | 3     | done   | `02-backend-commerce.md`     |
| Q13      | Product reports and their movement through the system           | 3     | done   | `02-backend-commerce.md`     |
| Q14      | Returns, refunds, and how money actually moves                  | 3     | done   | `02-backend-commerce.md`     |
| Q15      | Reviews, visibility, purchase gating, and voting                | 3     | done   | `02-backend-commerce.md`     |
| Q16      | Seller notifications and why seller features are split up       | 4     | done   | `03-backend-operations.md`   |
| Q17      | Users module and its responsibilities                           | 4     | done   | `03-backend-operations.md`   |
| Q18      | Utils helpers and how they are used                             | 4     | done   | `03-backend-operations.md`   |
| Q19      | `app.js`, logging, libraries, and backend practices             | 4     | done   | `03-backend-operations.md`   |
| Q20      | Frontend organization and general structure                     | 5     | done   | `04-frontend-foundations.md` |
| Q21      | What lives in `core/` and why                                   | 5     | done   | `04-frontend-foundations.md` |
| Q23      | Detailed `core/` internals: Razorpay, HTTP, models, and more    | 5     | done   | `04-frontend-foundations.md` |
| Q24      | Why wishlist state lives in `core/`                             | 5     | done   | `04-frontend-foundations.md` |
| Q25      | Why layouts are separate folders                                | 5     | done   | `04-frontend-foundations.md` |
| Q26      | Account layout vs account feature module                        | 5     | done   | `04-frontend-foundations.md` |
| Q27      | Admin module/routes organization, including seller routes       | 5     | done   | `04-frontend-foundations.md` |
| Q28      | Overall separation/open design decisions                        | 5     | done   | `04-frontend-foundations.md` |
| Q29      | Frontend auth flow and how auth files connect                   | 5     | done   | `04-frontend-foundations.md` |
| Q30      | Frontend cart flow and Razorpay/checkout handoff                | 6     | done   | `05-frontend-features.md`    |
| Q31      | Catalog frontend internals                                      | 6     | done   | `05-frontend-features.md`    |
| Q32      | Home page frontend internals                                    | 6     | done   | `05-frontend-features.md`    |
| Q33      | Orders frontend internals                                       | 6     | done   | `05-frontend-features.md`    |
| Q34      | Why reports and returns each have one shared service file       | 6     | done   | `05-frontend-features.md`    |
| Q35      | Reviews organization and service placement                      | 6     | done   | `05-frontend-features.md`    |
| Q36      | Why the search module has two files                             | 6     | done   | `05-frontend-features.md`    |
| Q37      | Seller frontend module organization and uneven service layout   | 6     | done   | `05-frontend-features.md`    |
| Q38      | Wishlist module placement                                       | 6     | done   | `05-frontend-features.md`    |
| Q39      | Shared UI usage and connections                                 | 7     | done   | `05-frontend-features.md`    |
| Q40      | Confirm dialog and product-card behavior                        | 7     | done   | `05-frontend-features.md`    |
| Q41      | Pipes and formatting helpers                                    | 7     | done   | `05-frontend-features.md`    |
| Q42      | Angular config files: `app.config`, server config, etc.         | 7     | done   | `05-frontend-features.md`    |
| Q43      | `app.ts`, `app.routes.ts`, and the route tree                   | 7     | done   | `05-frontend-features.md`    |
| Q44      | Environment files and how API URLs are selected                 | 7     | done   | `05-frontend-features.md`    |
| Q45      | `main.ts`, `server.ts`, and remaining entry files               | 7     | done   | `05-frontend-features.md`    |
| Q46      | Frontend authentication: interceptor, refresh, guards           | 7     | done   | `05-frontend-features.md`    |

The original prompt skips Q22; numbering is preserved exactly.

## Planned answer files

- `01-backend-foundations.md` - Q1-Q6
- `02-backend-commerce.md` - Q7-Q15
- `03-backend-operations.md` - Q16-Q19
- `04-frontend-foundations.md` - Q20-Q29
- `05-frontend-features.md` - Q30-Q46
- `06-end-to-end-flows.md` - completed cross-cutting traces: order, money, auth, email/queue

## Original request (verbatim)

```text
now we have to do somthings big we need to understannd this project porperly and what the hell is going on here propery and how are things and what are the ways we have used for the diffrent things and all the architacture together and why things are the way they are and database and how things are connected in that as well in the mermaild code and and all the configs of the diffren things like email s3 and databse and many other things, i also want you to tell me facts like for example we have used the presigned put for the uploads and also we have made this things indexible somehow i dont know how but you will have to tell me were is what and how this things and where are they and how they like in which file i will find what and how this are i need to know this things properly cause lets say i am gonna be asked the question on how this whole project is working and i shoud be able to explain everdission in this project and why they are the way they are. and i am gonna give you questins of my own but base on your expertice you will have to write things and other things questions as well which can be asked from all this and also you have to tell me when you anser and relavent folders and files. my questions

1.config i undersand,what is even folder and were and they getting used and whats happning in there
2.why infra folder and folders in them and also files in them this different things and what are they doing as well,why didn't we just added things in the config just like the db config why this made this way ?and what are this files doing and where are those playing their part and also is there any specifc things which i shoud know about this things in files and some configuration worth knowing
3.in the middle ware if there are some things which i shoud know about and also what is this requested.js this is i any aother things worth telling me
4.how are the analytics are being tracked how do you know how many page vies and things hpning and visitors and stuff what is that
5. and anythings in the admin folder in the modules i shhoud know about and stuff
6.what the hell is auth-action-token.model.js why is this named liked this and why is refresh token model and this are separet why cant they be just one what is the issue here, and also anything in this files i shoud know about code wise and other auth folder files, over all explain auths whole flow properly
7.in cart what is presenterand why is it being used and why are cookie folder separe in here why cant it be insde of this things somewere in the cart, and also same code wise anythings usefull and woth knowing thigs in folder
8.also same in the catalog we have the presenter and why also in that folder things which i shoud know
9. email i know templates folder and things are injected in this and stuff and woker see the rabbit mqs stuff and but you have to explain to me property how things are moving here and any configs or somthings else i shoud know about cause of the expirey of the validation link and also forgot password and tother stuff and all of this that is pecially you need to give me properly ok
10.explain the homepage module i understand the i undersand this is for changing the frontend layout and stuff
11.order this is important one cause how the order work and this is important what things are at the freez like order piece related to the stock of things how will this work and also cause stokes and many users are for purchasing and then we have stock and limmed so how does this work and also we have many stages of the one oreder and items and stuff so yeah you will have to explain to me this stuff  properly
12.this is the most inprotant stuff how is everthings working and in the payment cause you know this is like root of all the things and how are all the things handled and what are the things which are used like on the database level and what we have dones things and things to keep in mind with the accordance to our system so explain this to me properly ok ever file and all the things mostly databse leve things and query and razor pay angela and stuff focuse on this things
13. product report epxplain to me this properly as well and how this things are and how are things mocing here
14.mechanism for the return and stuff all the things properly and how the money works with thigs and razor pay and how money moves cause lets say there are real accounts envoved and stuff, so how does it work, cause this is real important here
15.how the review works cuase we are shoign things to the different users like and stuff as well
16. seller notification how does it work and also why  did we need to make the things for seller sweparet like seller orders and seller products and stuff cuast this things can all be under seller and their controller and servrses adn stuff so why did we even do this
17. users what are the things int his and how are things in this are
18.utils and things related to this and how things are in each utils and how are they being helpfull and stuff we need to know all about this things
19. app js and things related to this and also and also logging and all the things and stuff which are like added and other library and stuff which we used and stuff so tell me about all of this things and how they are and things we take care of and practices and things which we soud know and stuff

now lets move to Frontend

20.all the use full things we need to know from the start on how this thing are organized and stuff and also what is used and how thing are in general

21. what the fuck are in this core folder and how this things are and stuff we need to know this,like analiitics and auth and why are they here and how are they working

23. i am not gonna tell you but all the thing in this core folders in the detail for eample razorpay and http and model and everythings like this

24. you have to explain things like why are the wishlist in the core folder like why do this nees to be there, cause i specifically mentiend that we need to add the thing in order ad stuff like module so component and inside which we will have the html css and ts file and service file and routes files, so it makes much more sense to addd the whilist in the module as well cause is has all the things for example it has it own page and route and everthing sproperly so this makes more sense there

25.why are account layout and storefront layout and stuff are present in the separet folders here why do we need to do this this does not make much sense like why we have all this things separet like this

26. and then we have the account and diffren things in the module as well rather than layour and as well so why do we need this now so why are this things made separet when they make much more sence together and can be handel more appropriately like this so why have we do that

27. in the admin we have different things like category and dashbour and stuff like this and also in the route file we have then added the thins for he seller route in there with admin related routes, why wheret this things handel properly like this in here like this like serves for the admin and serves for the for the seller separet and stuff and html related to admin in one module and properly hadel or this things that way so why we chose to make a mess like this which will be way hard to follow and understand here

28. so this is the things the separet of things why did we made this desion of doing this thigs like this

29.also i am cant comment too much on the auth module cause i dont know how are they being used and how this things are connected as well so you have to explain to me all of this things in the detail as well like for example how are things connected how things are happning and stuff like that

30.now in the cart also explain all the things properly as well what thing are used and how the razorpay or anythings comes in to play and hwo thinga re confermed and doned as well

31.catalog explain all the things in the details as well like how are they i need to know this thigs are working and stuff in proper detail on what happning and how

32. also home how are things in that and how are they movings  and whats happnig in this

33. orders all the details related to that cause there are many files are in there

34. why does report and return have only one sevice file and why was this needed cant it be handeld somewere else properly whats happpning here

35.while revies dont have the services file dont it need to talk to backend and why did we made it separet and handeld it properly like that

36.why is that search module has things like two files and why did it had to be like this and what happning here

37. seller inside we have way to many and several things, but as i mentined erlier you added seller somere and made things related to there which we have things for here as well, in its modules we have some things have the servies file whie some dont and some has sevices file but here are not properly organed like they are not in the sub module of seller they are in the seller while some are in the proper folder some aren't so why is this dont you think properly putting them rogehter and organizing code together woud have been much better opetion here like each modules inside are gonne need eaches sevice files or sothings like thins so why not make it proper like this and why this dession which is confusing and separet in a way that it makes no sense all the folder in the seller module think and explain them properly as well causse why i mean we coud have followed the structure so why this mess and stuff

38. and again we have wishlist module here while we were talking about this just above so why are this here placed here hald assed like this here with two files while it could have been perfect properly as i mentioned

39. we have some shared ui are they being used properly or just at few places and how are they biend used here and and what stuff is happing here you need to explain this properly in detail file are folder and what are they doing and how they are connected and stuff i need to understand this properly

40. like the diaog box and stuff like this and i understand that this things are shown on product card but also explain to me this things properly ok

41.all the pipes and what have you created and what are they and how are they and what is happning here and how are hey following

42.all the config files which i see like app.config.server and also app and stuff in detail

43.app file and app rotes file why dont we have proper routes there and why some looks like diffren and other looks different so explain this things as well explain all the route in this properly

44.the environment file and things in that how are they being used and stuff like that detaild explaination on why they are need and how they are helping and stuff

45.and other file and things related to main and othe things

46.and also the most importan things related to the fronend the authentication and how things are moving in with this, like iterspeter and stuff how authtings are being refreshed and how validation and thinga are happnning and stuff here properly cause understainf this is really important here


so here i have gave you the questions, and things which i need to understand here and your job here is to understand this things clearly and technically how things are happning and whats going on, also when you explain to me stuff also you will have to refece the code files were i shoud look at and see when you are mentining stuff and also tell me how things are connected and how things are going and what is happning there propely specifically not some just randome things and also the approached we have taken and how are things haddel in the real life as well and what hadels what and why is things doned the way they are and stuff like that, also your job is to give me proper answer and stuff if there is one you dont have to made things up and defend things if they are wrong you need to be solid and proper explainer and software engineer here, and if you things stuffs which i pointed out makes sense that that can also be a case too and we can work on those improvements properly were needed you dont have to make things up if there are fuck ups in here, you need to explain stuff properly not and evaluate the software and code base scalablity properly thats what you need to have in mind, and also you will have to explain to me the archtature and database thigs and stuff way properly as well as the rabbit mq and stuff and mailing and that things so yeah this is what we want think properly

now when it comes to handling this huge as prompt you are not gonna be able to just read all the things at once and read all the files and then gonna start anwring me i can get that you need to take one take the few questions as a time each questions has a folder and files associated with them read them properlu and try to answer them by thinking properly, and also thats how you are gonna be handeling all of this things and its gonna can be 4 or five read me files if you want to make it for the ease of your convience, and thats how you are gonna be doing this dont brute force things think propely on each question and then write the answers take a time one one by one we will get throught this, and after all this is done you can also somewere explain the full flow of things as well full flow of the order full flow of the money or full flow of of the authentication or email and rabbit mq related things flow just the name a few so yeah this is the way you shod move and before even starting you shod add all fo this prompt in the some explaner foder and inside that some read me so that if this things you can read and answer cause all of this instructions and questions are gonna go our of your contex in some time so first add this whole prompt in the ream me as it is work by word, and then add the marker on top so you can track things like which questions you have answed and which remains and all the instruction which i am wring right now you must remember all of this properly ok
```

## Notes for the explainer

- The repository already has a high-level `README.md`; this folder is the deeper, interview-ready
  explanation with file-level references and design analysis.
- The tracker is intentionally redundant with the answer files so progress survives context loss.
- When a question exposes a real structural inconsistency, record it as a finding rather than
  rationalizing it.
