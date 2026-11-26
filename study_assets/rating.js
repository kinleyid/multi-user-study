
var id; // global container for "id" url parameter
var narratives; // global container for narratives to be rated

var jsPsych = initJsPsych({
  on_finish: function() {
  	// upload results and go to final screen
  	upload_results_retry(jsPsych.data.get().csv(), final_screen);
  },
  on_trial_start: send_update_from_ptpt,
  on_trial_finish: send_update_from_ptpt
});

jatos.onLoad(function() {
    id = jatos.urlQueryParameters['id'];
    jsPsych.data.addProperties({batch: jatos.batchProperties.title, id: id, expt_phase: get_expt_phase()});
    narratives = apply_allocation();
    var rating_task = create_rating_task(narratives);
    var ptpt_data = jatos.batchSession.get(id);
    rating_task = skip_completed_trials(rating_task, ptpt_data, 'rating_data');
    jsPsych.run(rating_task);
});
/*
function allocate_narratives() {
	var shared_data = jatos.batchSession.getAll();
	var all_narratives = shared_data['admin']['narratives'];
	var allocation_mode = get_input_param('rating_allocation_mode') || 'all-others';
	if (allocation_mode == 'all') {
		allocated_narratives = all_narratives;
	} else if (allocation_mode == 'all-others') {
		// Filter to remove own narratives
		var allocated_narratives = [];
		var i, cand_narr;
		for (i = 0; i < all_narratives.length; i++) {
			cand_narr = all_narratives[i];
			if (cand_narr['writer'] != id) {
				allocated_narratives.push(cand_narr);
			}
		}
	} else if (allocation_mode == 'opponents') {
		// Filter to remove narratives from other participants who agree
		var own_perspective = shared_data[id]['perspective'];
		var allocated_narratives = [];
		var i, cand_narr;
		for (i = 0; i < all_narratives.length; i++) {
			cand_narr = all_narratives[i];
			writer_perspective = shared_data[cand_narr['writer']]['perspective']
			if (writer_perspective != own_perspective) {
				allocated_narratives.push(cand_narr);
			}
		}
	} else if (allocation_mode == 'allies') {
		// Filter to remove narratives from other participants who agree
		var own_perspective = shared_data[id]['perspective'];
		var allocated_narratives = [];
		var i, cand_narr;
		for (i = 0; i < all_narratives.length; i++) {
			cand_narr = all_narratives[i];
			writer_perspective = shared_data[cand_narr['writer']]['perspective']
			if (writer_perspective == own_perspective) {
				allocated_narratives.push(cand_narr);
			}
		}
	} else if (allocation_mode == 'min-per-combo') {
		// For each combination of narrative's expressed view and writer's held view,
		// randomly select some minimum number to be rated
		var allocated_narratives = [];
		var min_per_combo = get_input_param('min_per_combo');
		var perspectives = get_input_param('perspectives');
		var i, j, k, narrative_perspective, writer_perspective;
		for (i = 0; i < perspectives.length; i++) {
			narrative_perspective = perspectives[i];
			for (j = 0; j < perspectives.length; j++) {
				writer_perspective = perspectives[j];
				// Get candidate narratives
				var candidate_narratives = [];
				var narrative, writer;
				for (k = 0; k < all_narratives.length; k++) {
					narrative = all_narratives[k];
					// Does this narrative express the right perspective for the current combo?
					if (narrative['perspective'] == narrative_perspective) {
						// Is the narrative's writer not the rater?
						writer = narrative['writer'];
						if (writer != id) {
							// Is the writer's perspective right for the current combo?
							if (shared_data[writer]['perspective'] == writer_perspective) {
								candidate_narratives.push(narrative)
							}
						}
					}
				}
				// Sample from candidate narratives
				var sample = jsPsych.randomization.sampleWithoutReplacement(candidate_narratives, min_per_combo);
				allocated_narratives = allocated_narratives.concat(sample);
			}
		}
	}
	// Shuffle
	allocated_narratives = jsPsych.randomization.shuffle(allocated_narratives);
	return allocated_narratives;
}
*/

function apply_allocation() {
	var allocated_narratives = []
	var admin_data = jatos.batchSession.get('admin');
	var all_narratives = admin_data['narratives'];
	var allocation = admin_data['allocation'][id];
	// allocation specifies subject-perspective combos---pick them out of the array
	var i;
	for (i = 0; i < all_narratives.length; i++) {
		var narrative = all_narratives[i];
		if (allocation.includes(narrative['id'])) {
			allocated_narratives.push(narrative);
		}
	}
	shuffle(allocated_narratives)
	return allocated_narratives;
}

function create_rating_task(narratives) {
	var shared_data = jatos.batchSession.getAll();
	var timeline = [];
	var ni; // narrative idx
	for (ni = 0; ni < narratives.length; ni++) {
		// get json input
		var rating_timeline_input = get_input_param('rating_timeline');
		// convert to trials
		var rating_timeline = jatos_input_to_jspsych_trials(
			rating_timeline_input,
			// txt replacements:
			{
				"%PERS%": narratives[ni]['perspective'],
				"%NARR%": narratives[ni]['txt']
			},
			// data:
			{
				'writer': narratives[ni]['writer'],
				'narrative_perspective': narratives[ni]['perspective'],
				'narrative_id': narratives[ni]['id'],
				'writer_perspective': narratives[ni]['writer_perspective'],
				'rater_perspective': shared_data[id]['perspective']
			}
		);
		/*
		var ratings_json = jatos.studyJsonInput['ratings'];
		if (jatos.batchJsonInput['ratings']) {
			ratings_json = jatos.batchJsonInput['ratings'];
		}
		var ratings = JSON.parse(JSON.stringify(ratings_json)); // deep copy
		var ri; // rating idx
		for (ri = 0; ri < ratings.length; ri++) {
			rating_trial = {}
			rating_trial.type = {
				'vas': jsPsychHtmlVasResponse,
				'likert': jsPsychSurveyLikert,
				'text': jsPsychSurveyText
			}[ratings[ri]['type']];
			// get user-defined params
			params = ratings[ri]['params'];
			// insert default params where necessary
			var p;
			for (p in params) {
				rating_trial[p] = params[p];
			}
			// insert narrative wherever %NARR% occurs
			// insert perspective wherever %PERS% occurs
			for (p in rating_trial) {
				if (typeof rating_trial[p] == 'string') {
					rating_trial[p] = rating_trial[p].replace('%NARR%', narratives[ni]['txt']);
					rating_trial[p] = rating_trial[p].replace('%PERS%', narratives[ni]['perspective']);
				}
			}
			// add data field to record perspective being rated
			rating_trial['data'] = {
				'writer': narratives[ni]['writer'],
				'perspective': narratives[ni]['perspective']
			}
			// add functions to update batch data
			rating_trial['on_start'] = send_update_from_ptpt;
			rating_trial['on_finish'] = send_update_from_ptpt;
			// append to timeline
			timeline.push(rating_trial);
		}
		*/
		timeline = timeline.concat(rating_timeline);
	}
	return timeline;
}

function final_screen() {
	send_update_from_ptpt();
	var div = jsPsych.getDisplayElement();
	div.innerHTML = div.innerHTML = get_input_param('post_rating_message') || "Experiment finished!"
}