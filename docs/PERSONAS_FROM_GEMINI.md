 # System Personas                                                                                                                                       
                                                                                                                                                         
 This document defines the primary users of the Trivia Hosting system, their characteristics, workflows, and the permissions required to perform their   
  roles. These personas inform the design and security requirements of the "Trivia Time" rebuild.                                                         
                                                                                                                                                         
 ---                                                                                                                                                     
                                                                                                                                                         
 ## 1. The Host (Game Master)                                                                                                                            
                                                                                                                                                         
 The Host is the primary operator of a live trivia session. They are responsible for initiating the game, managing its progression, and ensuring a fair  
  experience for all players.                                                                                                                             
                                                                                                                                                         
 ### Characteristics                                                                                                                                     
 - **Technical Context**: Typically uses a desktop or laptop to manage the dashboard while projecting the game for others.                               
 - **Focus**: Real-time control, timing, and engagement.                                                                                                 
 - **Goals**: Successfully run a game without technical hitches; manage player scores and disputes.                                                      
                                                                                                                                                         
 ### Key Workflows                                                                                                                                       
  **Authentication**: Logs in via a non-anonymous provider (e.g., Google or Email/Password).                                                          
  **Game Setup**: Selects a quiz from the library and initializes a new `gameState`.                                                                  
  **Lobby Management**: Monitors players as they join; starts the game once the group is ready.                                                       
  **Live Control**: Manages the timer (start/pause/stop), advances slides (next/previous), and triggers answer reveals.                               
  **Scoring Oversight**: Reviews submitted answers and manually adjusts scores if necessary (e.g., for subjective "Short Answer" questions).          
  **Closure**: Ends the session and displays the final scoreboard.                                                                                    
                                                                                                                                                         
 ### Permissions (Firebase)                                                                                                                              
 - **Read/Write**: `gameState` (full control).                                                                                                           
 - **Read/Write**: `quizzes` and `questions` (full access).                                                                                              
 - **Read/Write**: `players` (can update any player's `score` or `online` status).                                                                       
 - **Read**: `answers` (can view all submissions).                                                                                                       
                                                                                                                                                         
 ---                                                                                                                                                     
                                                                                                                                                         
 ## 2. The Content Creator (Editor)                                                                                                                      
                                                                                                                                                         
 The Content Creator prepares the material used in trivia sessions. In many cases, this is the same individual as the Host, but the role focuses on      
  preparation rather than execution.                                                                                                                      
                                                                                                                                                         
 ### Characteristics                                                                                                                                     
 - **Technical Context**: Uses the Quiz Editor interface.                                                                                                
 - **Focus**: Content quality, clarity, and variety.                                                                                                     
 - **Goals**: Create engaging questions quickly; use AI assistance to generate distractors or verify facts.                                              
                                                                                                                                                         
 ### Key Workflows                                                                                                                                       
  **Quiz Creation**: Initializes a new quiz structure with a title and metadata.                                                                      
  **Slide Management**: Adds, removes, and reorders slides (Title, Multiple Choice, Short Answer, Scoreboard) using a drag-and-drop interface.        
  **Content Authoring**: Writes question text and specifies correct answers.                                                                          
  **AI Assistance**: Uses integrated LLM tools (e.g., Gemini) to generate plausible distractors for multiple-choice questions.                        
  **Asset Management**: Uploads images to accompany specific slides.                                                                                  
  **Validation**: Ensures all questions have required fields (e.g., `correctAnswer`) before saving.                                                   
                                                                                                                                                         
 ### Permissions (Firebase)                                                                                                                              
 - **Read/Write**: `quizzes` and `questions` (full access).                                                                                              
 - **No Access**: `gameState` or live `answers` (unless acting as Host).                                                                                 
                                                                                                                                                         
 ---                                                                                                                                                     
                                                                                                                                                         
 ## 3. The Player (Participant)                                                                                                                          
                                                                                                                                                         
 The Player is the end-user participating in a live session. They require a low-friction entry point and an intuitive interface for submitting answers.  
                                                                                                                                                         
 ### Characteristics                                                                                                                                     
 - **Technical Context**: Mobile-first; joins via a QR code or short URL.                                                                                
 - **Focus**: Speed of response and personal performance.                                                                                                
 - **Goals**: Join quickly; submit correct answers before the timer expires; track their position on the leaderboard.                                    
                                                                                                                                                         
 ### Key Workflows                                                                                                                                       
  **Joining**: Accesses the player URL and authenticates anonymously.                                                                                 
  **Profile Setup**: Enters a display name to join the lobby.                                                                                         
  **Active Participation**: Views the current question synced from the `gameState`.                                                                   
  **Answer Submission**: Selects an option or types a response and submits it.                                                                        
  **Feedback**: Views immediate feedback after a reveal (Correct/Incorrect) and sees their current streak and score.                                  
                                                                                                                                                         
 ### Permissions (Firebase)                                                                                                                              
 - **Anonymous Auth**: Required for all interactions.                                                                                                    
 - **Read**: `gameState` (to sync with the Host).                                                                                                        
 - **Write**: Own `players/{uid}` record (can set `name` and `online` status).                                                                           
 - **Write**: `answers/{questionId}/{uid}` (only when `gameState/timerStatus` is 'running' or 'countdown').                                              
 - **No Access**: `quizzes` or global `questions` bank.                                                                                                  
                                                                                                                                                         
 ---                                                                                                                                                     
                                                                                                                                                         
 ## Summary of Permissions                                                                                                                               
                                                                                                                                                         
 | Persona | Auth Type | Game State | Quizzes/Library | Player Profiles | Answers |                                                                      
 | :--- | :--- | :--- | :--- | :--- | :--- |                                                                                                             
 | **Host** | Non-Anon | Full Control | Full Control | Full Control | Read All |                                                                         
 | **Creator** | Non-Anon | No Access | Full Control | No Access | No Access |                                                                           
 | **Player** | Anonymous | Read Only | No Access | Write Own | Write Own (Gated) |
