from app.responder import choose_tool, summarize_tool_results


def test_choose_tool_branches():
    assert choose_tool("Is SX318 on time today?")[0] == "get_flight_status"
    assert choose_tool("What is baggage allowance?")[0] == "search_knowledge_base"
    assert choose_tool("How many miles do I have?")[0] == "get_member_miles"
    assert choose_tool("Find flights from Singapore to Tokyo next week")[0] == "search_flights"
    tool, args = choose_tool("Find flights from Paris to Zurich")
    assert tool == "search_flights"
    assert args["origin"] == "CDG"
    assert args["destination"] == "ZRH"


def test_summary_from_tool_messages():
    text = summarize_tool_results(
        [
            {"role": "tool", "name": "get_member_miles", "content": '{"loggedIn":true,"milesBalance":128450,"tier":"navigator"}'}
        ]
    )
    assert "128450" in text
