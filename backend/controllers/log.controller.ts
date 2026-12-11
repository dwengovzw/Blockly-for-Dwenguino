// Import contact model
import Logitem from '../models/logitem.model.js';
import { v4 } from 'uuid';
import { EVENT_NAMES } from '../utils/event_names.js';
import Validator from '../utils/validator.js';


let newSessionId = function(req, res) {
    let id = v4();
    console.debug(id);
    res.status(200).send(id);
};

let event = function(req, res) {  
  let logitem = new Logitem();

  const { 
    timestamp,
    sessionId,
    activityId,
    eventName,
    data
  } = req.body;

  let errors = Validator.validateLoggingFields(timestamp, eventName);
  if (errors.length > 0) {
    res.status(401).send(errors);
  } else {
    if (req.user){
      logitem.userId = req.user._id;
    } else {
      //logitem.userId = "anonymous"
    }
    
    logitem.sessionId = sessionId;
    logitem.activityId = activityId;
    logitem.timestamp = timestamp;
    logitem.eventName = eventName;
    logitem.data = data;

    // Save the logitem to the database
    // If the event was a workspace change: 
    // Spawn a thread after saving the item to generate the functional vector
    logitem.save()
    .then(item => {
      // If the event is a changedworkspace event, generate functional vector otherwise just save the event
      if (req.body.eventName == EVENT_NAMES.changedWorkspace){
        let id = item._id;
        res.sendStatus(200);
      } else {
        res.sendStatus(200);
      }
    })
    .catch(err => {
      console.debug(err);
      res.status(500).send(`Error when saving files: ${err}`);
    });
  }
};


export { event, newSessionId };