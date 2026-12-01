# Pepper - Christmas at the Hospital

GIN456 project, Group C (Jingle Bots).

Pepper (NAOqi 2.5) hosts a small Christmas event in the hospital hall. It greets the patients, lets them pick an activity on its tablet, and ends with a photo and a short feedback question. Patients can answer by voice or by tapping the tablet.

## Activities

- **Greeting (UC-01):** Pepper says hello and shows the activities menu.
- **Christmas quiz (UC-02):** five questions about Christmas.
- **Memory cards (UC-03):** find the 4 Christmas pairs.
- **Christmas story (UC-05):** "The Christmas Puppy". Patients choose what Leo takes outside, whether to help the puppy, the puppy's name and a Christmas activity.
- **Closing (UC-06):** lucky number, photo with a QR code, a pose, feedback and goodbye.

## Running it

Open `memo cards.pml` in Choregraphe, connect to Pepper and play the behavior.

Each activity is a QiChat dialog (`*_enu.top`) with its own tablet page in `html/`. The dialogs and pages talk to each other through ALMemory events.

## Work repartition

| Member | Work                                         |
| ------ | -------------------------------------------- |
| NAME   | NAME'S PART                                  |
| NAME   | Christmas quiz (UC-02)                       |
| NAME   | Christmas story (UC-05): dialog and pictures |
| NAME   | NAME'S PART                                  |
